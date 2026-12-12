import unittest
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import main
from database import Base, Category as DbCategory, Email, Sentiment as DbSentiment, SlaConfig, Status as DbStatus, Team as DbTeam, Ticket, Urgency as DbUrgency
from ingest import ingest_email
from schemas import Category, EmailInput, Sentiment, Urgency
from sla import check_sla_escalation
from thread_merge import find_or_create_ticket


class RequestedRegressionTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)
        self.db = self.Session()
        self.db.add(SlaConfig())
        self.db.commit()

        def override_db():
            session = self.Session()
            try:
                yield session
            finally:
                session.close()

        main.app.dependency_overrides[main.get_db] = override_db
        self.client = TestClient(main.app)

    def tearDown(self):
        main.app.dependency_overrides.clear()
        self.db.close()
        self.engine.dispose()

    def add_ticket(self, sender, subject, body, order_id=None, category=DbCategory.refund,
                   urgency=DbUrgency.medium, team=DbTeam.finance, deadline=None, received_at=None):
        received_at = received_at or datetime.now(timezone.utc)
        ticket = Ticket(
            sender_name="Customer", sender_email=sender, subject=subject,
            category=category, confidence=0.9, reason_tags=[], urgency=urgency,
            sentiment=DbSentiment.neutral, order_id=order_id, account_id=None,
            summary=body, requested_action="Review", status=DbStatus.new,
            assigned_team=team, deadline=deadline, email_count=1,
        )
        self.db.add(ticket)
        self.db.flush()
        self.db.add(Email(
            ticket_id=ticket.id, sender_name="Customer", sender_email=sender,
            subject=subject, body=body, received_at=received_at,
        ))
        self.db.commit()
        return ticket, received_at

    def create_thread_email(self, sender, subject, body, order_id=None, category=Category.refund,
                            urgency=Urgency.medium, received_at=None):
        return find_or_create_ticket(
            self.db, sender, "Customer", subject, body,
            received_at or datetime.now(timezone.utc), category, urgency,
            Sentiment.neutral, order_id, None, body, "Review",
        )

    def test_merge_raises_urgency_without_missing_import(self):
        self.create_thread_email("merge@example.com", "Refund ORD-10", "Need refund for ORD-10", "ORD-10")
        ticket, outcome = self.create_thread_email(
            "merge@example.com", "Re: Refund ORD-10", "Following up on refund for ORD-10", "ORD-10"
        )
        self.assertEqual(outcome, "merged")
        self.assertEqual(ticket.urgency, Urgency.high)

    def test_ingest_rolls_back_when_email_processing_fails(self):
        from unittest.mock import patch
        email = EmailInput(sender_email="rollback@example.com", subject="Refund", body="Please refund this payment")
        with patch("ingest.classify_email", side_effect=RuntimeError("triage failed")), patch.object(self.db, "rollback", wraps=self.db.rollback) as rollback:
            with self.assertRaises(RuntimeError):
                ingest_email(email, self.db)
        rollback.assert_called()

    def test_sla_deadline_uses_first_email_received_at(self):
        received_at = datetime(2026, 12, 1, 9, tzinfo=timezone.utc)
        result = ingest_email(EmailInput(
            sender_email="sla@example.com", subject="Refund request ORD-55",
            body="Please refund order ORD-55", received_at=received_at,
        ), self.db)
        ticket = self.db.get(Ticket, result.ticket_id)
        deadline = ticket.deadline.replace(tzinfo=timezone.utc) if ticket.deadline.tzinfo is None else ticket.deadline
        self.assertEqual(deadline, received_at + timedelta(hours=24))

    def test_sla_fallback_uses_first_email_when_deadline_is_missing(self):
        first_received = datetime.now(timezone.utc) - timedelta(hours=72)
        ticket, _ = self.add_ticket(
            "fallback-sla@example.com", "Product question", "How does the product work?",
            category=DbCategory.inquiry, urgency=DbUrgency.low, team=DbTeam.support,
            deadline=None, received_at=first_received,
        )
        check_sla_escalation(self.db)
        self.db.refresh(ticket)
        deadline = ticket.deadline.replace(tzinfo=timezone.utc) if ticket.deadline.tzinfo is None else ticket.deadline
        self.assertAlmostEqual(deadline.timestamp(), (first_received + timedelta(hours=48)).timestamp(), delta=1)
        self.assertTrue(ticket.is_overdue)

    def test_critical_bug_uses_critical_bug_hours(self):
        received_at = datetime(2026, 12, 1, 9, tzinfo=timezone.utc)
        result = ingest_email(EmailInput(
            sender_email="bug@example.com", subject="Cannot log in",
            body="Cannot log in to the production service", received_at=received_at,
        ), self.db)
        ticket = self.db.get(Ticket, result.ticket_id)
        deadline = ticket.deadline.replace(tzinfo=timezone.utc) if ticket.deadline.tzinfo is None else ticket.deadline
        self.assertEqual(ticket.category, DbCategory.bug)
        self.assertEqual(ticket.urgency, DbUrgency.critical)
        self.assertEqual(deadline, received_at + timedelta(hours=4))

    def test_api_datetime_fields_end_in_z(self):
        ticket, received_at = self.add_ticket(
            "dates@example.com", "Refund", "Please check refund", deadline=datetime(2026, 12, 2, 9, tzinfo=timezone.utc)
        )
        response = self.client.get(f"/api/tickets/{ticket.id}")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertTrue(payload["deadline"].endswith("Z"))
        self.assertTrue(payload["emails"][0]["received_at"].endswith("Z"))

    def test_different_order_ids_never_merge(self):
        self.create_thread_email("orders@example.com", "Refund for order", "Please refund my recent order number 123", "ORD-123")
        _, outcome = self.create_thread_email(
            "orders@example.com", "Re: Refund for order", "Please refund my recent order number 456", "ORD-456"
        )
        self.assertEqual(outcome, "created")

    def test_short_generic_body_does_not_merge_by_body_similarity(self):
        self.create_thread_email(
            "generic@example.com", "Refund ORD-1",
            "Thank you for your assistance; I appreciate your help and please let me know. "
            "The refund for order ORD-1 is still missing.",
            "ORD-1",
        )
        _, outcome = self.create_thread_email(
            "generic@example.com", "Question about profile settings", "Thanks!", None, Category.inquiry, Urgency.low
        )
        self.assertEqual(outcome, "created")
        _, generic_outcome = self.create_thread_email(
            "generic@example.com", "Question about annual plan",
            "Thank you for your assistance; I appreciate your help and please let me know.",
            None, Category.inquiry, Urgency.low,
        )
        self.assertEqual(generic_outcome, "created")

    def test_merge_keeps_ticket_category_team_and_never_delays_deadline(self):
        original_deadline = datetime(2026, 12, 1, 11, tzinfo=timezone.utc)
        ticket, received_at = self.add_ticket(
            "preserve@example.com", "Refund ORD-88", "Refund request for ORD-88",
            order_id="ORD-88", team=DbTeam.senior_review, deadline=original_deadline,
            received_at=datetime(2026, 12, 1, 9, tzinfo=timezone.utc),
        )
        ingest_email(EmailInput(
            sender_email="preserve@example.com", subject="Re: Refund ORD-88",
            body="Any update on refund for order ORD-88?",
            received_at=received_at + timedelta(minutes=30),
        ), self.db)
        self.db.refresh(ticket)
        self.assertEqual(ticket.category, DbCategory.refund)
        self.assertEqual(ticket.assigned_team, DbTeam.senior_review)
        actual = ticket.deadline.replace(tzinfo=timezone.utc) if ticket.deadline.tzinfo is None else ticket.deadline
        self.assertLessEqual(actual, original_deadline)

    def test_unknown_senders_do_not_merge_with_each_other(self):
        first = ingest_email(EmailInput(subject="Export broken", body="The report export fails every time and blocks our team from finishing monthly work."), self.db)
        second = ingest_email(EmailInput(subject="Export broken", body="The report export fails every time and blocks our team from finishing monthly work."), self.db)
        self.assertEqual(first.outcome, "created")
        self.assertEqual(second.outcome, "created")
        self.assertNotEqual(first.ticket_id, second.ticket_id)

    def test_duplicate_requires_same_sender_subject_and_body(self):
        first, outcome = self.create_thread_email(
            "dupe@example.com", "Refund request", "Please refund order ORD-2", "ORD-2"
        )
        self.assertEqual(outcome, "created")
        _, exact_outcome = self.create_thread_email(
            "dupe@example.com", "Refund request", "Please refund order ORD-2", "ORD-2"
        )
        self.assertEqual(exact_outcome, "duplicate")
        _, different_subject_outcome = self.create_thread_email(
            "dupe@example.com", "Billing question", "Please refund order ORD-2", "ORD-2"
        )
        self.assertNotEqual(different_subject_outcome, "duplicate")
        _, different_sender_outcome = self.create_thread_email(
            "another@example.com", "Refund request", "Please refund order ORD-2", "ORD-2"
        )
        self.assertNotEqual(different_sender_outcome, "duplicate")

    def test_duplicate_search_checks_all_same_sender_body_matches(self):
        body = "Please review this detailed billing request for my account."
        ticket_a, _ = self.add_ticket(
            "history@example.com", "General billing question", body,
            received_at=datetime(2026, 12, 1, 8, tzinfo=timezone.utc),
        )
        ticket_b, received_at = self.add_ticket(
            "history@example.com", "Refund request", body,
            received_at=datetime(2026, 12, 1, 9, tzinfo=timezone.utc),
        )
        from thread_merge import _body_hash, _clean_body
        for email in self.db.query(Email).filter(Email.ticket_id.in_([ticket_a.id, ticket_b.id])).all():
            email.cleaned_body_hash = _body_hash(_clean_body(email.body))
        self.db.commit()

        _, outcome = self.create_thread_email(
            "history@example.com", "Re: Refund request", body, None, Category.refund,
            Urgency.medium, received_at + timedelta(minutes=1),
        )
        self.assertEqual(outcome, "duplicate")


if __name__ == "__main__":
    unittest.main()
