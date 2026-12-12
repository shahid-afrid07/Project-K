"""SLA deadlines, escalation, overdue logic."""
from datetime import datetime, timedelta, timezone
from typing import Optional
from sqlalchemy.orm import Session
from database import Ticket, Email, SlaConfig
from schemas import Category, Urgency, Status


CATEGORY_HOURS = {
    Category.bug: "bug_hours",
    Category.refund: "refund_hours",
    Category.inquiry: "inquiry_hours",
    Category.spam: None,
}


def compute_deadline(
    category: Category,
    first_email_received_at: datetime,
    sla: SlaConfig,
    urgency: Optional[Urgency] = None,
) -> Optional[datetime]:
    """
    Compute deadline from ticket's first email received_at.
    Spam has no deadline (return None).
    Returns timezone-aware UTC datetime.
    """
    if category == Category.spam:
        return None

    # Ensure first_email_received_at is timezone-aware
    if first_email_received_at.tzinfo is None:
        first_email_received_at = first_email_received_at.replace(tzinfo=timezone.utc)
    else:
        first_email_received_at = first_email_received_at.astimezone(timezone.utc)

    # Critical bugs (urgency == critical) use critical_bug_hours
    if category == Category.bug and urgency == Urgency.critical:
        hours = sla.critical_bug_hours
    elif category == Category.bug:
        hours = sla.bug_hours
    else:
        attr = CATEGORY_HOURS.get(category)
        hours = getattr(sla, attr, 24) if attr else 24

    return first_email_received_at + timedelta(hours=hours)


def check_sla_escalation(db: Session) -> int:
    """
    Run SLA checks on all open tickets.
    - Near breach (warning_percent% time left): set is_escalated=True, raise urgency once
    - Past deadline: is_overdue=True, urgency=critical
    Returns number of tickets updated.
    """
    sla = db.query(SlaConfig).first()
    if not sla:
        return 0

    tickets = db.query(Ticket).filter(Ticket.status != Status.resolved).all()
    updated = 0
    now = datetime.now(timezone.utc)

    for ticket in tickets:
        changed = False

        # Compute deadline if not set
        if ticket.deadline is None and ticket.category != Category.spam:
            first_email = db.query(Email).filter(Email.ticket_id == ticket.id).order_by(Email.received_at, Email.id).first()
            first_received_at = first_email.received_at if first_email else ticket.created_at
            ticket.deadline = compute_deadline(ticket.category, first_received_at, sla, ticket.urgency)
            changed = True

        if ticket.deadline is None:
            # Spam or no deadline
            ticket.seconds_left = None
            ticket.is_overdue = False
            ticket.is_escalated = False
            if changed:
                updated += 1
            continue

        # Seconds left - ensure deadline is timezone-aware
        deadline = ticket.deadline
        if deadline.tzinfo is None:
            deadline = deadline.replace(tzinfo=timezone.utc)
        else:
            deadline = deadline.astimezone(timezone.utc)

        delta = deadline - now
        seconds_left = int(delta.total_seconds())
        ticket.seconds_left = seconds_left

        # Overdue
        if seconds_left <= 0:
            if not ticket.is_overdue:
                ticket.is_overdue = True
                ticket.urgency = Urgency.critical
                changed = True
        else:
            ticket.is_overdue = False

        # Near breach (escalation)
        # Calculate total SLA duration to determine warning threshold
        total_seconds = _get_total_sla_seconds(ticket.category, sla, ticket.urgency)
        if total_seconds > 0:
            warning_threshold = total_seconds * (sla.warning_percent / 100.0)
            if seconds_left <= warning_threshold and not ticket.is_escalated:
                ticket.is_escalated = True
                ticket.urgency = _raise_urgency(ticket.urgency)
                changed = True
            elif seconds_left > warning_threshold and ticket.is_escalated:
                # Could de-escalate but spec says "raise urgency once only"
                pass

        if changed:
            updated += 1

    if updated:
        db.commit()

    return updated


def recalculate_all_sla(db: Session) -> int:
    """
    Recompute deadlines for all open tickets after SLA config change.
    Returns number of tickets updated.
    """
    sla = db.query(SlaConfig).first()
    if not sla:
        return 0

    tickets = db.query(Ticket).filter(Ticket.status != Status.resolved).all()
    updated = 0

    for ticket in tickets:
        if ticket.category != Category.spam:
            first_email = db.query(Email).filter(Email.ticket_id == ticket.id).order_by(Email.received_at).first()
            first_email_time = first_email.received_at if first_email else ticket.created_at
            new_deadline = compute_deadline(ticket.category, first_email_time, sla, ticket.urgency)
            if new_deadline != ticket.deadline:
                ticket.deadline = new_deadline
                updated += 1

    if updated:
        db.commit()

    # Run escalation check
    check_sla_escalation(db)

    return updated


def get_seconds_left(deadline: Optional[datetime]) -> Optional[int]:
    """Seconds until deadline (negative if overdue)."""
    if not deadline:
        return None
    now = datetime.now(timezone.utc)
    delta = deadline - now
    return int(delta.total_seconds())


def _get_total_sla_seconds(category: Category, sla: SlaConfig, urgency: Optional[Urgency] = None) -> int:
    """Get total SLA duration in seconds for a category and urgency."""
    if category == Category.bug and urgency == Urgency.critical:
        return int(sla.critical_bug_hours * 3600)
    elif category == Category.bug:
        return int(sla.bug_hours * 3600)
    elif category == Category.refund:
        return int(sla.refund_hours * 3600)
    elif category == Category.inquiry:
        return int(sla.inquiry_hours * 3600)
    return 0


def _raise_urgency(level: Urgency) -> Urgency:
    """Raise urgency by one step, capped at critical."""
    order = [Urgency.low, Urgency.medium, Urgency.high, Urgency.critical]
    try:
        idx = order.index(level)
    except ValueError:
        return Urgency.critical
    return order[min(idx + 1, len(order) - 1)]
