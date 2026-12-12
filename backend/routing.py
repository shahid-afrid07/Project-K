"""Smart ticket routing to teams."""
from typing import Optional
from database import Email, SlaConfig, Status, Ticket
from schemas import Category, Team, Urgency
import re


def assign_team(
    category: Category,
    order_id: Optional[str] = None,
    account_id: Optional[str] = None,
    refund_amount: Optional[float] = None,
    sla: Optional[SlaConfig] = None,
    settings=None,
    text: str = "",
) -> Team:
    """
    Route ticket to team based on category + rules.
    - bug -> tech
    - refund -> finance (or senior_review if amount >= threshold)
    - inquiry -> support
    - spam -> none
    """
    rule = matching_keyword_rule(text, settings)
    if rule:
        return Team(rule["team"])

    if category == Category.refund:
        # Check if amount exceeds senior review threshold
        threshold = sla.senior_review_amount if sla else 1000.0
        if refund_amount and refund_amount >= threshold:
            return Team.senior_review
    if settings:
        routes = settings.category_routes or {}
        if category.value in routes:
            return Team(routes[category.value])

    if category == Category.bug:
        return Team.tech
    if category == Category.refund:
        return Team.finance
    if category == Category.inquiry:
        return Team.support
    if category == Category.spam:
        return Team.none
    return Team.none


def matching_keyword_rule(text: str, settings=None):
    """Return the first configured rule with a whole-word keyword match."""
    for rule in getattr(settings, "keyword_rules", []) or []:
        for keyword in rule.get("keywords", []):
            keyword = keyword.strip()
            if keyword and re.search(rf"\b{re.escape(keyword)}\b", text, re.IGNORECASE):
                return rule
    return None


def apply_keyword_urgency(text: str, urgency: Urgency, settings=None) -> Urgency:
    """Apply a configured urgency escalation, if its keyword rule matches."""
    rule = matching_keyword_rule(text, settings)
    if rule and rule.get("urgency") == Urgency.critical.value:
        return Urgency.critical
    return urgency


def reroute_open_tickets(db, sla, settings) -> int:
    """Apply current routing and urgency rules to every unresolved ticket."""
    tickets = db.query(Ticket).filter(Ticket.status != Status.resolved).all()
    for ticket in tickets:
        emails = db.query(Email).filter(Email.ticket_id == ticket.id).all()
        text = " ".join(f"{email.subject} {email.body}" for email in emails)
        ticket.assigned_team = assign_team(
            ticket.category,
            ticket.order_id,
            ticket.account_id,
            refund_amount=_extract_refund_amount(text),
            sla=sla,
            settings=settings,
            text=text,
        )
        ticket.urgency = apply_keyword_urgency(text, ticket.urgency, settings)
    db.commit()
    from sla import recalculate_all_sla
    recalculate_all_sla(db)
    return len(tickets)


def _extract_refund_amount(text: str) -> Optional[float]:
    """Extract dollar amount from refund request text."""
    # Match $XXX, XXX dollars, XXX.XX, etc.
    amount = r"((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)"
    patterns = [
        r"\$" + amount,
        amount + r"\s*dollars?",
        amount + r"\s*usd",
        r"amount\s*[:$]?\s*" + amount,
        r"charged\s*[:$]?\s*" + amount,
    ]
    for pattern in patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            try:
                return float(match.group(1).replace(",", ""))
            except ValueError:
                pass
    return None
