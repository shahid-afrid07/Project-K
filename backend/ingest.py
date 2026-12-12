"""Email ingestion: paste, CSV/JSON upload, sample inbox loader."""
from typing import List, Dict, Any
from datetime import datetime, timezone, timedelta
from sqlalchemy.orm import Session
from schemas import EmailInput, IngestResult, BulkResult
from database import Email, Ticket, Status as DbStatus
from triage import classify_email, extract_entities, compute_urgency, compute_sentiment, _raise_urgency
from thread_merge import find_or_create_ticket
from routing import apply_keyword_urgency, assign_team, _extract_refund_amount
from sla import compute_deadline, check_sla_escalation
from settings_store import get_app_settings


def ingest_email(email_input: EmailInput, db: Session) -> IngestResult:
    try:
        result = _ingest_email(email_input, db)
        settings = get_app_settings(db)
        if result.outcome == "created" and settings.auto_generate_reply_drafts:
            from ai import generate_reply_draft
            ticket = db.get(Ticket, result.ticket_id)
            if ticket:
                generate_reply_draft(ticket, db)
        return result
    except Exception:
        db.rollback()
        raise


def _ingest_email(email_input: EmailInput, db: Session) -> IngestResult:
    """
    Ingest a single email.
    Returns IngestResult with outcome: created, merged, duplicate.
    """
    # Parse input
    if email_input.raw_text:
        parsed = _parse_raw_text(email_input.raw_text)
        sender_name = parsed.get("sender_name") or email_input.sender_name or "Unknown"
        sender_email = parsed.get("sender_email") or email_input.sender_email or "unknown@example.com"
        subject = parsed.get("subject") or email_input.subject or "(no subject)"
        body = parsed.get("body") or email_input.body or ""
        received_at = _normalize_received_at(parsed.get("received_at") or email_input.received_at)
    else:
        sender_name = email_input.sender_name or "Unknown"
        sender_email = str(email_input.sender_email) if email_input.sender_email else "unknown@example.com"
        subject = email_input.subject or "(no subject)"
        body = email_input.body or ""
        received_at = _normalize_received_at(email_input.received_at)

    # Triage
    category, confidence, reason_tags = classify_email(sender_name, sender_email, subject, body)
    sentiment = compute_sentiment(f"{subject} {body}")
    urgency = compute_urgency(category, subject, body, sentiment)
    order_id, account_id, summary, requested_action = extract_entities(sender_email, subject, body)
    settings = get_app_settings(db)
    routing_text = f"{subject} {body}"
    urgency = apply_keyword_urgency(routing_text, urgency, settings)

    # Thread/merge
    ticket, outcome = find_or_create_ticket(
        db, sender_email, sender_name, subject, body, received_at,
        category, urgency, sentiment, order_id, account_id,
        summary, requested_action, confidence, reason_tags,
        subject_similarity_threshold=settings.subject_similarity_threshold,
        body_similarity_threshold=settings.body_similarity_threshold,
        reopen_resolved_on_followup=settings.reopen_resolved_on_followup,
    )

    # Only new tickets receive initial routing. A follow-up must preserve the
    # existing team's assignment.
    from database import SlaConfig
    sla = db.query(SlaConfig).first()
    if outcome == "created":
        ticket.assigned_team = assign_team(
            ticket.category,
            ticket.order_id,
            ticket.account_id,
            refund_amount=_extract_refund_amount(f"{subject} {body}"),
            sla=sla,
            settings=settings,
            text=routing_text,
        )

    # Compute from the first email. A merge may shorten the deadline (for
    # example, if urgency escalates), but must never move it later.
    if sla and outcome != "duplicate":
        first_email = db.query(Email).filter(Email.ticket_id == ticket.id).order_by(Email.received_at).first()
        first_email_time = first_email.received_at if first_email else received_at
        calculated_deadline = compute_deadline(ticket.category, first_email_time, sla, ticket.urgency)
        if outcome == "created" or ticket.deadline is None:
            ticket.deadline = calculated_deadline
        elif calculated_deadline is not None:
            current_deadline = ticket.deadline
            if current_deadline.tzinfo is None:
                current_deadline = current_deadline.replace(tzinfo=timezone.utc)
            if calculated_deadline < current_deadline:
                ticket.deadline = calculated_deadline

    db.commit()
    db.refresh(ticket)

    return IngestResult(outcome=outcome, ticket_id=ticket.id, reason=f"Processed as {outcome}")


def bulk_upload(file, db: Session) -> BulkResult:
    """
    Bulk upload CSV or JSON file.
    Expected columns: sender_name, sender_email, subject, body, received_at
    """
    import csv
    import json
    from io import StringIO, BytesIO

    content = file.file.read()
    filename = file.filename or ""

    results = BulkResult(processed=0, created=0, merged=0, duplicates=0, errors=[])

    try:
        if filename.lower().endswith(".csv"):
            text = content.decode("utf-8")
            reader = csv.DictReader(StringIO(text))
            rows = list(reader)
        elif filename.lower().endswith(".json"):
            rows = json.loads(content.decode("utf-8"))
        else:
            results.errors.append("Unsupported file format. Use CSV or JSON.")
            return results

        for row in rows:
            results.processed += 1
            try:
                email_input = EmailInput(
                    sender_name=row.get("sender_name"),
                    sender_email=row.get("sender_email"),
                    subject=row.get("subject"),
                    body=row.get("body"),
                    received_at=_normalize_received_at(row.get("received_at")) if row.get("received_at") else None,
                )
                result = ingest_email(email_input, db)
                results.ticket_ids.append(result.ticket_id)
                if result.outcome == "created":
                    results.created += 1
                elif result.outcome == "merged":
                    results.merged += 1
                elif result.outcome == "duplicate":
                    results.duplicates += 1
            except Exception as e:
                db.rollback()
                results.errors.append(f"Row {results.processed}: {str(e)}")

    except Exception as e:
        results.errors.append(f"Parse error: {str(e)}")

    return results


def load_sample_inbox(db: Session) -> BulkResult:
    """
    Load sample_emails.json into the database.
    Sample emails should use timestamps relative to 'now' so countdowns work in demo.
    """
    import json
    import os

    sample_path = os.path.join(os.path.dirname(__file__), "sample_emails.json")
    if not os.path.exists(sample_path):
        return BulkResult(processed=0, created=0, merged=0, duplicates=0, errors=["sample_emails.json not found"])

    with open(sample_path) as f:
        emails = json.load(f)

    now = datetime.now(timezone.utc)
    results = BulkResult(processed=0, created=0, merged=0, duplicates=0, errors=[])

    # Process oldest first so follow-ups and duplicates see their original ticket.
    emails = sorted(emails, key=lambda item: float(item.get("hours_ago", 0)), reverse=True)
    for i, email in enumerate(emails):
        results.processed += 1
        offset_hours = float(email.get("hours_ago", (len(emails) - i) * 2))
        received_at = now - timedelta(hours=offset_hours)

        try:
            requested_status = DbStatus(email["status"]) if email.get("status") else None
            email_input = EmailInput(
                sender_name=email.get("sender_name"),
                sender_email=email.get("sender_email"),
                subject=email.get("subject"),
                body=email.get("body"),
                received_at=received_at,
            )
            result = ingest_email(email_input, db)
            results.ticket_ids.append(result.ticket_id)
            if requested_status is not None:
                ticket = db.get(Ticket, result.ticket_id)
                if ticket:
                    ticket.status = requested_status
                    db.commit()
            if result.outcome == "created":
                results.created += 1
            elif result.outcome == "merged":
                results.merged += 1
            elif result.outcome == "duplicate":
                results.duplicates += 1
        except Exception as e:
            db.rollback()
            results.errors.append(f"Email {i}: {str(e)}")

    # Run SLA checks to set overdue flags
    check_sla_escalation(db)

    return results


def _parse_raw_text(raw: str) -> Dict[str, Any]:
    """Extract sender, subject, body from raw pasted email text."""
    import re
    parsed = {}
    lines = raw.split("\n")
    header_pattern = re.compile(r"^\s*(from|to|cc|bcc|date|sent|subject|reply-to):", re.IGNORECASE)
    if not any(header_pattern.match(line) for line in lines):
        return {"body": raw.strip()}

    body_start = 0

    for i, line in enumerate(lines):
        if line.lower().startswith("from:"):
            parsed["sender_email"] = line[5:].strip()
            # Try to extract name <email>
            match = re.match(r"(.+?)\s*<(.+?)>", parsed["sender_email"])
            if match:
                parsed["sender_name"] = match.group(1).strip()
                parsed["sender_email"] = match.group(2).strip()
        elif line.lower().startswith("subject:"):
            parsed["subject"] = line[8:].strip()
        elif line.strip() == "" and body_start == 0:
            body_start = i + 1
            break

    parsed["body"] = "\n".join(lines[body_start:]).strip()
    return parsed


def _normalize_received_at(dt_val: str | datetime | None) -> datetime:
    """Parse ISO 8601 string or datetime to timezone-aware UTC datetime."""
    if dt_val is None:
        return datetime.now(timezone.utc)
    if isinstance(dt_val, datetime):
        if dt_val.tzinfo is None:
            return dt_val.replace(tzinfo=timezone.utc)
        return dt_val.astimezone(timezone.utc)
    # String parsing
    dt_str = dt_val
    try:
        if dt_str.endswith("Z"):
            dt_str = dt_str[:-1] + "+00:00"
        dt = datetime.fromisoformat(dt_str)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return datetime.now(timezone.utc)
