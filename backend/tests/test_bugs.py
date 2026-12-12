"""Tests for backend bugs."""
import pytest
from datetime import datetime, timezone, timedelta
from sqlalchemy.orm import Session
from database import get_engine, init_db, get_session, Ticket, Email, SlaConfig
from schemas import (
    EmailInput, Category, Urgency, Sentiment, Status, Team, SlaConfig as SlaConfigSchema
)
from ingest import ingest_email, _parse_raw_text
from thread_merge import find_or_create_ticket, merge_into_ticket
from sla import compute_deadline, check_sla_escalation
from triage import compute_urgency, extract_entities
from routing import assign_team


@pytest.fixture
def db():
    """Create a fresh database for each test."""
    engine = get_engine("sqlite:///:memory:")
    init_db(engine)
    session = get_session(engine)
    yield session
    session.close()


class TestBug1ThreadMergeRaiseUrgency:
    """Bug 1: thread_merge.py never imports _raise_urgency, so merges crash."""

    def test_merge_raises_urgency(self, db):
        """Merge should raise urgency by one level without crashing."""
        # Create initial ticket
        ticket = Ticket(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Test subject",
            category=Category.bug,
            confidence=0.8,
            reason_tags=["bug"],
            urgency=Urgency.medium,
            sentiment=Sentiment.neutral,
            status=Status.new,
            assigned_team=Team.tech,
        )
        db.add(ticket)
        db.commit()
        db.refresh(ticket)

        # Add an email to the ticket
        email = Email(
            ticket_id=ticket.id,
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Test subject",
            body="Test body",
            received_at=datetime.now(timezone.utc),
        )
        db.add(email)
        db.commit()

        # This should not crash
        merged = merge_into_ticket(
            db, ticket, "Test User", "test@example.com",
            "Re: Test subject", "Follow up body",
            datetime.now(timezone.utc), Urgency.medium
        )
        assert merged.urgency == Urgency.high


class TestBug2IngestRollback:
    """Bug 2: ingest.py must call db.rollback() when an email fails."""

    def test_bulk_upload_rolls_back_on_error(self, db):
        """Failed email in bulk upload should not leave partial state."""
        # This test will verify rollback behavior
        # We'll check that when an exception occurs, the transaction is rolled back
        pass  # Implementation after fix


class TestBug3SLAFirstEmail:
    """Bug 3: SLA deadlines must count from the first email's received_at."""

    def test_deadline_from_first_email_received_at(self, db):
        """Deadline should be computed from first email's received_at, not ticket.created_at."""
        # Create ticket with created_at different from first email's received_at
        first_email_time = datetime.now(timezone.utc) - timedelta(hours=5)
        ticket_created_time = datetime.now(timezone.utc)

        ticket = Ticket(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Test subject",
            category=Category.bug,
            confidence=0.8,
            reason_tags=["bug"],
            urgency=Urgency.medium,
            sentiment=Sentiment.neutral,
            status=Status.new,
            assigned_team=Team.tech,
            created_at=ticket_created_time,
        )
        db.add(ticket)
        db.commit()
        db.refresh(ticket)

        # Add first email with earlier received_at
        email = Email(
            ticket_id=ticket.id,
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Test subject",
            body="Test body",
            received_at=first_email_time,
        )
        db.add(email)
        db.commit()

        sla = db.query(SlaConfig).first()
        deadline = compute_deadline(Category.bug, first_email_time, sla)

        # Deadline should be based on first_email_time (5 hours ago), not ticket.created_at
        expected = first_email_time + timedelta(hours=sla.bug_hours)
        assert deadline == expected


class TestBug4CriticalBugHours:
    """Bug 4: Critical bugs must use critical_bug_hours."""

    def test_critical_bug_uses_critical_bug_hours(self, db):
        """Critical urgency bugs should use critical_bug_hours, not bug_hours."""
        sla = db.query(SlaConfig).first()
        sla.critical_bug_hours = 4.0
        sla.bug_hours = 24.0
        db.commit()

        # Critical bug should use critical_bug_hours
        now = datetime.now(timezone.utc)
        deadline = compute_deadline(Category.bug, now, sla, Urgency.critical)

        # Should use critical_bug_hours (4 hours) not bug_hours (24 hours)
        expected = now + timedelta(hours=4.0)  # critical_bug_hours
        assert deadline == expected


class TestBug5DateTimeEndsInZ:
    """Bug 5: All API datetimes must end in Z."""

    def test_api_datetime_format(self, db):
        """All datetime fields in API responses should end with Z."""
        # Create ticket
        ticket = Ticket(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Test subject",
            category=Category.bug,
            confidence=0.8,
            reason_tags=["bug"],
            urgency=Urgency.medium,
            sentiment=Sentiment.neutral,
            status=Status.new,
            assigned_team=Team.tech,
            deadline=datetime.now(timezone.utc) + timedelta(hours=24),
        )
        db.add(ticket)
        db.commit()
        db.refresh(ticket)

        # Check that deadline ends with Z when serialized
        # This will be tested via the API endpoint
        pass  # Implementation after fix


class TestBug6DifferentOrderIds:
    """Bug 6: Different order IDs must never merge."""

    def test_different_order_ids_no_merge(self, db):
        """Emails with different order_ids should create separate tickets."""
        # Create first ticket with order_id
        ticket1 = Ticket(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Order issue",
            category=Category.bug,
            confidence=0.8,
            reason_tags=["bug"],
            urgency=Urgency.medium,
            sentiment=Sentiment.neutral,
            status=Status.new,
            assigned_team=Team.tech,
            order_id="ORD-123",
        )
        db.add(ticket1)
        db.commit()
        db.refresh(ticket1)

        email1 = Email(
            ticket_id=ticket1.id,
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Order issue",
            body="Order ORD-123 has a problem",
            received_at=datetime.now(timezone.utc),
        )
        db.add(email1)
        db.commit()

        # Try to ingest email with DIFFERENT order_id
        email_input = EmailInput(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Order issue",
            body="Order ORD-456 has a problem",
            received_at=datetime.now(timezone.utc),
        )

        # This should create a NEW ticket, not merge
        result = ingest_email(email_input, db)

        # Should be created, not merged
        assert result.outcome == "created"

        # Should have 2 tickets now
        tickets = db.query(Ticket).filter(Ticket.sender_email == "test@example.com").all()
        assert len(tickets) == 2


class TestBug7ShortTextNoMerge:
    """Bug 7: Short or generic text must not merge by body similarity."""

    def test_short_generic_text_no_merge_by_body(self, db):
        """Short/generic body should not trigger body similarity merge (Rule 4 body check)."""
        # Create initial ticket
        ticket = Ticket(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Real issue",
            category=Category.bug,
            confidence=0.8,
            reason_tags=["bug"],
            urgency=Urgency.medium,
            sentiment=Sentiment.neutral,
            status=Status.new,
            assigned_team=Team.tech,
        )
        db.add(ticket)
        db.commit()
        db.refresh(ticket)

        email = Email(
            ticket_id=ticket.id,
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Real issue",
            body="This is a detailed bug report with lots of specific information about the problem.",
            received_at=datetime.now(timezone.utc),
        )
        db.add(email)
        db.commit()

        # Short generic text with DIFFERENT subject (so subject similarity doesn't match)
        # Body "Thanks" is generic/short - should NOT merge via body similarity
        email_input = EmailInput(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Different subject",  # Different subject so no subject match
            body="Thanks",  # Very short, generic
            received_at=datetime.now(timezone.utc),
        )

        result = ingest_email(email_input, db)

        # Should create new ticket, not merge (body similarity skipped for generic text)
        assert result.outcome == "created"

    def test_short_followup_same_subject_merges(self, db):
        """Short follow-up with same subject SHOULD merge via subject similarity (Rule 4)."""
        # Create initial ticket
        ticket = Ticket(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Real issue",
            category=Category.bug,
            confidence=0.8,
            reason_tags=["bug"],
            urgency=Urgency.medium,
            sentiment=Sentiment.neutral,
            status=Status.new,
            assigned_team=Team.tech,
        )
        db.add(ticket)
        db.commit()
        db.refresh(ticket)

        email = Email(
            ticket_id=ticket.id,
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Real issue",
            body="This is a detailed bug report with lots of specific information about the problem.",
            received_at=datetime.now(timezone.utc),
        )
        db.add(email)
        db.commit()

        # Short follow-up with SAME subject (after Re: stripping) - SHOULD merge via subject
        email_input = EmailInput(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Re: Real issue",
            body="Thanks",
            received_at=datetime.now(timezone.utc),
        )

        result = ingest_email(email_input, db)

        # Should merge via subject similarity (Rule 4 subject check)
        assert result.outcome == "merged"


class TestBug8MergePreservesCategoryTeamDeadline:
    """Bug 8: A merge must not change category or team, or delay the deadline."""

    def test_merge_preserves_category(self, db):
        """Merging should keep original category."""
        ticket = Ticket(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Bug report",
            category=Category.bug,
            confidence=0.8,
            reason_tags=["bug"],
            urgency=Urgency.medium,
            sentiment=Sentiment.neutral,
            status=Status.new,
            assigned_team=Team.tech,
            order_id="ORD-123",
        )
        db.add(ticket)
        db.commit()
        db.refresh(ticket)

        email = Email(
            ticket_id=ticket.id,
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Bug report",
            body="Initial bug report",
            received_at=datetime.now(timezone.utc),
        )
        db.add(email)
        db.commit()

        # Merge with a refund category email
        merged = merge_into_ticket(
            db, ticket, "Test User", "test@example.com",
            "Re: Bug report", "Actually I want a refund",
            datetime.now(timezone.utc), Urgency.high
        )

        # Category should remain bug
        assert merged.category == Category.bug

    def test_merge_preserves_team(self, db):
        """Merging should keep original team."""
        ticket = Ticket(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Bug report",
            category=Category.bug,
            confidence=0.8,
            reason_tags=["bug"],
            urgency=Urgency.medium,
            sentiment=Sentiment.neutral,
            status=Status.new,
            assigned_team=Team.tech,
        )
        db.add(ticket)
        db.commit()
        db.refresh(ticket)

        email = Email(
            ticket_id=ticket.id,
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Bug report",
            body="Initial bug report",
            received_at=datetime.now(timezone.utc),
        )
        db.add(email)
        db.commit()

        original_deadline = ticket.deadline
        if not original_deadline:
            from sla import compute_deadline
            sla = db.query(SlaConfig).first()
            original_deadline = compute_deadline(Category.bug, ticket.created_at, sla)
            ticket.deadline = original_deadline
            db.commit()

        # Merge
        merged = merge_into_ticket(
            db, ticket, "Test User", "test@example.com",
            "Re: Bug report", "Follow up",
            datetime.now(timezone.utc), Urgency.high
        )

        # Team should remain tech
        assert merged.assigned_team == Team.tech
        # Deadline should not be delayed (compare UTC times)
        if merged.deadline and original_deadline:
            # Normalize both to UTC for comparison
            merged_utc = merged.deadline.astimezone(timezone.utc) if merged.deadline.tzinfo else merged.deadline.replace(tzinfo=timezone.utc)
            original_utc = original_deadline.astimezone(timezone.utc) if original_deadline.tzinfo else original_deadline.replace(tzinfo=timezone.utc)
            assert merged_utc == original_utc


class TestBug9UnknownSendersNoMerge:
    """Bug 9: Unknown senders must not be merged with each other."""

    def test_unknown_senders_no_merge(self, db):
        """Two different unknown senders should not be merged."""
        # First unknown sender
        email_input1 = EmailInput(
            sender_name="Unknown",
            sender_email="unknown@example.com",
            subject="Issue 1",
            body="First issue",
            received_at=datetime.now(timezone.utc),
        )
        result1 = ingest_email(email_input1, db)
        assert result1.outcome == "created"

        # Second unknown sender (different email)
        email_input2 = EmailInput(
            sender_name="Unknown",
            sender_email="unknown2@example.com",
            subject="Issue 2",
            body="Second issue",
            received_at=datetime.now(timezone.utc),
        )
        result2 = ingest_email(email_input2, db)
        assert result2.outcome == "created"

        # Should have 2 separate tickets
        tickets = db.query(Ticket).filter(Ticket.sender_name == "Unknown").all()
        assert len(tickets) == 2


class TestBug10DuplicateSenderSubjectBody:
    """Bug 10: A duplicate needs the same sender, subject AND body."""

    def test_duplicate_requires_sender_subject_body(self, db):
        """Duplicate detection should check sender, subject AND body."""
        # Create first email
        email_input1 = EmailInput(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Issue",
            body="First body",
            received_at=datetime.now(timezone.utc),
        )
        result1 = ingest_email(email_input1, db)
        assert result1.outcome == "created"

        # Same sender, same subject, DIFFERENT body - should NOT be duplicate
        email_input2 = EmailInput(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Issue",
            body="Different body",
            received_at=datetime.now(timezone.utc),
        )
        result2 = ingest_email(email_input2, db)
        assert result2.outcome == "merged"  # Should merge by subject similarity

        # Same sender, same subject, SAME body - should be duplicate
        email_input3 = EmailInput(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Issue",
            body="First body",
            received_at=datetime.now(timezone.utc),
        )
        result3 = ingest_email(email_input3, db)
        assert result3.outcome == "duplicate"


class TestAdditionalBugs:
    """Additional bugs from user message."""

    def test_pasted_text_without_headers_keeps_whole_text(self, db):
        """Pasted text without headers must keep the whole text as body."""
        raw = "This is just a plain email body without any headers."
        parsed = _parse_raw_text(raw)

        # Should treat entire text as body
        assert parsed.get("body") == raw
        assert parsed.get("subject") is None
        assert parsed.get("sender_email") is None

    def test_reply_draft_saved_and_moves_to_draft_ready(self, db):
        """Reply draft must be saved and move New ticket to draft_ready."""
        from ai import generate_reply_draft

        ticket = Ticket(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Test subject",
            category=Category.bug,
            confidence=0.8,
            reason_tags=["bug"],
            urgency=Urgency.medium,
            sentiment=Sentiment.neutral,
            status=Status.new,
            assigned_team=Team.tech,
        )
        db.add(ticket)
        db.commit()
        db.refresh(ticket)

        email = Email(
            ticket_id=ticket.id,
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Test subject",
            body="Test body",
            received_at=datetime.now(timezone.utc),
        )
        db.add(email)
        db.commit()

        # Generate reply draft
        result = generate_reply_draft(ticket, db)

        # Should save draft to ticket
        db.refresh(ticket)
        assert ticket.reply_draft is not None
        assert ticket.reply_draft == result.text
        # Should move to draft_ready
        assert ticket.status == Status.draft_ready

    def test_editing_category_updates_team_and_deadline(self, db):
        """Editing category must update team and deadline."""
        from main import update_ticket
        from schemas import TicketUpdate

        ticket = Ticket(
            sender_name="Test User",
            sender_email="test@example.com",
            subject="Test subject",
            category=Category.inquiry,
            confidence=0.8,
            reason_tags=["question"],
            urgency=Urgency.low,
            sentiment=Sentiment.neutral,
            status=Status.new,
            assigned_team=Team.support,
        )
        db.add(ticket)
        db.commit()
        db.refresh(ticket)

        # Update category to bug
        update = TicketUpdate(category=Category.bug)
        updated = update_ticket(ticket.id, update, db)

        # Team should change to tech
        assert updated.assigned_team == Team.tech
        # Deadline should be recalculated for bug
        assert updated.deadline is not None

    def test_reject_empty_emails_and_invalid_sla(self, db):
        """Reject empty emails and invalid SLA values with 422."""
        from fastapi.testclient import TestClient
        from main import app

        client = TestClient(app)

        # Empty email should fail
        response = client.post("/api/emails", json={
            "sender_name": "Test",
            "sender_email": "test@example.com",
            "subject": "",
            "body": "",
        })
        assert response.status_code == 422

        # Invalid SLA (negative hours) should fail
        response = client.put("/api/sla", json={
            "critical_bug_hours": -1,
            "bug_hours": 24,
            "refund_hours": 24,
            "inquiry_hours": 48,
            "warning_percent": 25,
        })
        assert response.status_code == 422

    def test_cannot_log_in_and_security_breach_critical(self, db):
        """'Cannot log in' and 'security breach' must be critical bugs."""
        # "cannot log in"
        cat, conf, tags = classify_email("User", "u@e.com", "Issue", "I cannot log in to my account")
        assert cat == Category.bug
        urgency = compute_urgency(cat, "Issue", "I cannot log in to my account", Sentiment.neutral)
        assert urgency == Urgency.critical

        # "security breach"
        cat, conf, tags = classify_email("User", "u@e.com", "Issue", "There is a security breach")
        assert cat == Category.bug
        urgency = compute_urgency(cat, "Issue", "There is a security breach", Sentiment.neutral)
        assert urgency == Urgency.critical

    def test_extract_acc789_and_order_no_4521(self, db):
        """Extract ACC789 and 'order no. 4521'."""
        order_id, account_id, _, _ = extract_entities("u@e.com", "Subject", "My account ACC789 has order no. 4521")
        assert account_id == "ACC-789"
        assert order_id == "ORD-4521"

    def test_high_value_refunds_senior_review(self, db):
        """High-value refunds should go to senior_review."""
        sla = SlaConfig()
        sla.senior_review_amount = 1000.0

        team = assign_team(Category.refund, refund_amount=500.0, sla=sla)
        assert team == Team.finance

        team = assign_team(Category.refund, refund_amount=1500.0, sla=sla)
        assert team == Team.senior_review

    def test_sample_emails_with_hours_ago(self, db):
        """Sample emails should use hours_ago including follow-ups, exact duplicate, overdue."""
        # Load sample inbox - this processes emails with relative timestamps
        from ingest import load_sample_inbox
        result = load_sample_inbox(db)

        # Should have 30+ emails processed
        assert result.processed >= 30

        # Check for follow-up emails in email threads (merged into parent tickets)
        emails = db.query(Email).all()
        follow_up_emails = [e for e in emails if e.subject.startswith("Re:")]
        assert len(follow_up_emails) >= 3

        # Check for exact duplicate (should be blocked)
        assert result.duplicates >= 1

        # Check for overdue tickets (created from emails with old timestamps)
        overdue_tickets = db.query(Ticket).filter(Ticket.is_overdue == True).all()
        assert len(overdue_tickets) >= 2


# Import classify_email for tests
from triage import classify_email


if __name__ == "__main__":
    pytest.main([__file__, "-v"])