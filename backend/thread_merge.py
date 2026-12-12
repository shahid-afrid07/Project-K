"""Threading and duplicate prevention (6 ordered rules)."""
from typing import Optional, List
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from sqlalchemy import func
from database import Ticket, Email
from schemas import Category, Urgency, Status, Sentiment
from triage import _raise_urgency
from rapidfuzz import fuzz
import hashlib


def find_or_create_ticket(
    db: Session,
    sender_email: str,
    sender_name: str,
    subject: str,
    body: str,
    received_at: datetime,
    category: Category,
    urgency: Urgency,
    sentiment: Sentiment,
    order_id: Optional[str],
    account_id: Optional[str],
    summary: str,
    requested_action: str,
    confidence: float = 0.0,
    reason_tags: Optional[List[str]] = None,
    subject_similarity_threshold: float = 85.0,
    body_similarity_threshold: float = 70.0,
    reopen_resolved_on_followup: bool = True,
) -> tuple[Ticket, str]:
    """
    Apply 6 ordered rules to find existing ticket or create new one.
    Returns (ticket, outcome) where outcome in: created, merged, duplicate.

    Rules (in order):
    1. Duplicate: same sender + same cleaned body -> mark duplicate, no ticket
    2. Candidates: tickets from same sender only
    3. Both have order_id: same -> merge, different -> new ticket
    4. Subject match >= 85 (no Re:/Fwd:) OR body token_set_ratio >= 70 -> merge
    5. Short follow-up ("any update", "still waiting", "following up") + sender has exactly 1 open ticket -> merge
    6. Otherwise -> new ticket

    On merge: add email to history, raise urgency one level, keep category,
    reopen resolved ticket as new.
    """
    cleaned_body = _clean_body(body)
    body_hash = _body_hash(cleaned_body)
    clean_subject = _strip_thread_prefix(subject)
    sender_key = (sender_email or "").strip().lower()
    sender_is_known = sender_key not in {"", "unknown", "unknown@example.com", "none", "null"}

    # Rule 1: Duplicate - same sender, same subject (without Re:/Fwd:), and same cleaned body
    existing_dup = None
    if sender_is_known:
        duplicate_candidates = db.query(Email).filter(
            func.lower(func.trim(Email.sender_email)) == sender_key,
            Email.cleaned_body_hash == body_hash,
        ).all()
        existing_dup = next(
            (
                email for email in duplicate_candidates
                if _strip_thread_prefix(email.subject).casefold() == clean_subject.casefold()
            ),
            None,
        )
    if existing_dup:
        # Mark as duplicate, don't create ticket
        dup_email = Email(
            ticket_id=existing_dup.ticket_id,
            sender_name=sender_name,
            sender_email=sender_email,
            subject=subject,
            body=body,
            received_at=received_at,
            is_duplicate=True,
            cleaned_body_hash=body_hash,
        )
        db.add(dup_email)
        db.commit()
        # Return the existing ticket but with outcome "duplicate"
        ticket = db.query(Ticket).filter(Ticket.id == existing_dup.ticket_id).first()
        return ticket, "duplicate"

    # Get candidate tickets from same sender (not spam, not resolved unless reopened)
    candidates = []
    if sender_is_known:
        candidate_query = db.query(Ticket).filter(
            func.lower(func.trim(Ticket.sender_email)) == sender_key,
            Ticket.category != Category.spam,
        )
        if not reopen_resolved_on_followup:
            candidate_query = candidate_query.filter(Ticket.status != Status.resolved)
        candidates = candidate_query.all()

    # Rule 2 is implicit - we only look at same sender

    # Rule 3: Both have order_id
    # Track tickets with different order_ids to exclude from later rules
    different_order_id_tickets = set()
    if order_id:
        for ticket in candidates:
            if ticket.order_id == order_id:
                return merge_into_ticket(db, ticket, sender_name, sender_email, subject, body, received_at, urgency), "merged"
            elif ticket.order_id and ticket.order_id != order_id:
                # Different order_id -> never merge this ticket in later rules
                different_order_id_tickets.add(ticket.id)

    # Rule 4: Subject match >= 85 or body token_set_ratio >= 70
    # But skip tickets with different order_ids
    clean_subject = _strip_thread_prefix(subject)
    for ticket in candidates:
        if ticket.id in different_order_id_tickets:
            continue
        ticket_clean_subject = _strip_thread_prefix(ticket.subject)
        subject_ratio = fuzz.ratio(clean_subject.lower(), ticket_clean_subject.lower())
        if subject_ratio >= subject_similarity_threshold:
            return merge_into_ticket(db, ticket, sender_name, sender_email, subject, body, received_at, urgency), "merged"

        # Check body similarity against first email in ticket
        # But skip if new email body is too short or generic
        if not _is_generic_or_short(body):
            first_email = db.query(Email).filter(Email.ticket_id == ticket.id).order_by(Email.received_at).first()
            if first_email:
                body_ratio = fuzz.token_set_ratio(cleaned_body, _clean_body(first_email.body))
                if body_ratio >= body_similarity_threshold:
                    return merge_into_ticket(db, ticket, sender_name, sender_email, subject, body, received_at, urgency), "merged"

    # Rule 5: Short follow-up + exactly 1 open ticket
    # But exclude tickets with different order_ids
    open_tickets = [t for t in candidates if t.status != Status.resolved and t.id not in different_order_id_tickets]
    if _is_short_followup(body) and len(open_tickets) == 1:
        return merge_into_ticket(db, open_tickets[0], sender_name, sender_email, subject, body, received_at, urgency), "merged"

    # Rule 6: Create new ticket
    ticket = Ticket(
        sender_name=sender_name,
        sender_email=sender_email,
        subject=subject,
        category=category,
        confidence=confidence,
        reason_tags=reason_tags or [],
        urgency=urgency,
        sentiment=sentiment,
        order_id=order_id,
        account_id=account_id,
        summary=summary,
        requested_action=requested_action,
        status=Status.new,
        assigned_team=None,  # set by caller
        deadline=None,  # set by caller
        email_count=1,
    )
    db.add(ticket)
    db.flush()

    # Add first email
    email = Email(
        ticket_id=ticket.id,
        sender_name=sender_name,
        sender_email=sender_email,
        subject=subject,
        body=body,
        received_at=received_at,
        is_duplicate=False,
        cleaned_body_hash=body_hash,
    )
    db.add(email)
    db.commit()
    db.refresh(ticket)

    return ticket, "created"


def _clean_body(body: str) -> str:
    """Normalize body for duplicate detection (strip whitespace, signatures, etc.)."""
    import re
    # Remove extra whitespace
    body = re.sub(r"\s+", " ", body)
    # Remove common signatures
    body = re.sub(r"--\s*\n.*", "", body, flags=re.DOTALL)
    body = re.sub(r"sent from my (iPhone|Android|mobile).*", "", body, flags=re.IGNORECASE)
    return body.strip()


def _body_hash(body: str) -> str:
    """Hash cleaned body for duplicate detection."""
    return hashlib.sha256(body.encode()).hexdigest()[:64]


def _strip_thread_prefix(subject: str) -> str:
    """Remove Re:, Fwd:, etc. from subject."""
    import re
    return re.sub(r"^(re|fwd|fw):\s*", "", subject, flags=re.IGNORECASE).strip()


def _is_short_followup(body: str) -> bool:
    """Check if body is a short follow-up like 'any update', 'still waiting'."""
    followup_phrases = [
        "any update", "still waiting", "following up", "follow up", "just checking",
        "any news", "update please", "still no response", "haven't heard",
        "checking in", "bump", "ping",
    ]
    body_lower = body.lower().strip()
    return any(phrase in body_lower for phrase in followup_phrases) and len(body_lower) < 100


def _is_generic_or_short(body: str, min_length: int = 50) -> bool:
    """Check if body is too short or generic for similarity matching."""
    import re
    body_lower = body.lower().strip()
    if len(body_lower) < min_length:
        return True
    # Common generic responses that shouldn't trigger merges
    generic_phrases = [
        "thanks", "thank you", "ok", "okay", "sure", "yes", "no",
        "please", "thanks!", "thank you!", "ok thanks", "great",
        "understood", "got it", "will do", "fine", "alright",
    ]
    normalized = re.sub(r"[^a-z\s]", " ", body_lower)
    generic_sentences = (
        "thank you for your assistance", "thank you for your help", "thanks for your help",
        "thanks for the update", "thank you for the update", "i appreciate your help",
        "i appreciate it", "please let me know",
    )
    words = normalized.split()
    generic_words = {"thanks", "thank", "you", "ok", "okay", "sure", "yes", "no", "please", "great", "understood", "got", "it", "will", "do", "fine", "alright"}
    return (
        body_lower.rstrip(".!? ") in generic_phrases
        or any(phrase in normalized for phrase in generic_sentences)
        or bool(words) and all(word in generic_words for word in words)
    )


def merge_into_ticket(
    db: Session,
    ticket: Ticket,
    sender_name: str,
    sender_email: str,
    subject: str,
    body: str,
    received_at: datetime,
    urgency: Urgency,
    is_duplicate: bool = False,
) -> Ticket:
    """
    Add email to existing ticket, update urgency, reopen if resolved.
    """
    cleaned_body = _clean_body(body)
    body_hash = _body_hash(cleaned_body)

    # Add email to thread
    email = Email(
        ticket_id=ticket.id,
        sender_name=sender_name,
        sender_email=sender_email,
        subject=subject,
        body=body,
        received_at=received_at,
        is_duplicate=is_duplicate,
        cleaned_body_hash=body_hash,
    )
    db.add(email)

    # Raise urgency one level (capped at critical)
    ticket.urgency = _raise_urgency(ticket.urgency)

    # Reopen resolved ticket
    if ticket.status == Status.resolved:
        ticket.status = Status.new

    # Update counters
    ticket.email_count += 1
    ticket.updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(ticket)

    return ticket
