import csv
import json
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import ai
import main
from database import Base, Category as DbCategory, Email, Sentiment as DbSentiment, SlaConfig, Status as DbStatus, Team as DbTeam, Ticket, Urgency as DbUrgency
from ingest import _parse_raw_text, ingest_email, load_sample_inbox
from schemas import Category, EmailInput, Sentiment, SlaConfig as SlaConfigInput, TicketUpdate, Urgency
from triage import _get_classifier, classify_email, compute_urgency, extract_entities


BACKEND = Path(__file__).resolve().parents[1]


class BackendFeatureTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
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

    def test_headerless_pasted_email_preserves_all_text(self):
        pasted = "First paragraph.\n\nSecond paragraph stays too."
        self.assertEqual(_parse_raw_text(pasted)["body"], pasted)

    def test_reply_draft_is_saved_and_advances_new_ticket(self):
        ticket = Ticket(
            sender_name="Asha", sender_email="asha@example.com", subject="Need help",
            category=DbCategory.inquiry, confidence=0.8, reason_tags=[],
            urgency=DbUrgency.low, sentiment=DbSentiment.neutral,
            summary="Need help", requested_action="Answer question", status=DbStatus.new,
            assigned_team=DbTeam.support, email_count=1,
        )
        self.db.add(ticket)
        self.db.flush()
        self.db.add(Email(
            ticket_id=ticket.id, sender_name="Asha", sender_email="asha@example.com",
            subject=ticket.subject, body="Can you help?", received_at=datetime.now(timezone.utc),
        ))
        self.db.commit()

        with patch.object(ai, "_call_ollama", return_value=None):
            response = main.create_reply_draft(ticket.id, self.db)

        self.db.refresh(ticket)
        self.assertTrue(response.text)
        self.assertTrue(response.used_fallback)
        self.assertEqual(ticket.status, DbStatus.draft_ready)
        self.assertEqual(ticket.reply_draft, response.text)

    def test_category_edit_updates_team_and_deadline_from_first_email(self):
        received_at = datetime(2026, 12, 10, 8, tzinfo=timezone.utc)
        ticket = Ticket(
            sender_name="Ravi", sender_email="ravi@example.com", subject="App unavailable",
            category=DbCategory.inquiry, confidence=0.8, reason_tags=[],
            urgency=DbUrgency.critical, sentiment=DbSentiment.neutral,
            summary="App unavailable", requested_action="Fix", status=DbStatus.new,
            assigned_team=DbTeam.support, email_count=1,
        )
        self.db.add(ticket)
        self.db.flush()
        self.db.add(Email(
            ticket_id=ticket.id, sender_name="Ravi", sender_email="ravi@example.com",
            subject=ticket.subject, body="Cannot log in", received_at=received_at,
        ))
        self.db.commit()

        updated = main.update_ticket(
            ticket.id,
            TicketUpdate(category=Category.bug, urgency=Urgency.critical),
            self.db,
        )

        self.assertEqual(updated.assigned_team, DbTeam.tech)
        stored_deadline = updated.deadline
        if stored_deadline.tzinfo is None:  # SQLite drops timezone metadata.
            stored_deadline = stored_deadline.replace(tzinfo=timezone.utc)
        self.assertEqual(stored_deadline, received_at + timedelta(hours=4))

    def test_empty_email_and_invalid_sla_return_422(self):
        self.assertEqual(self.client.post("/api/emails", json={}).status_code, 422)
        self.assertEqual(
            self.client.post("/api/emails", json={"raw_text": "From: user@example.com\nSubject:   \n\n"}).status_code,
            422,
        )
        self.assertEqual(
            self.client.post("/api/emails", json={"raw_text": "Subject: Account question"}).status_code,
            200,
        )
        response = self.client.put("/api/sla", json={"critical_bug_hours": 0})
        self.assertEqual(response.status_code, 422)

    def test_classifier_training_data_has_120_plus_rows_and_four_labels(self):
        with (BACKEND / "training_data.csv").open(newline="", encoding="utf-8") as source:
            rows = list(csv.DictReader(source))
        self.assertGreaterEqual(len(rows), 120)
        self.assertEqual({row["category"] for row in rows}, {"bug", "refund", "inquiry", "spam"})
        classifier, vectorizer = _get_classifier()
        self.assertIsNotNone(classifier)
        self.assertIsNotNone(vectorizer)

    def test_keyword_matching_uses_whole_words_and_critical_phrases(self):
        _, _, tags = classify_email("", "", "Debugging guide", "A guide to debugging tools.")
        self.assertNotIn("bug", tags)

        for text in ("Cannot log in", "We detected a security breach"):
            category, _, _ = classify_email("", "", text, "")
            urgency = compute_urgency(category, text, "", Sentiment.neutral)
            self.assertEqual(category, Category.bug)
            self.assertEqual(urgency, Urgency.critical)

    def test_account_and_order_number_extraction(self):
        order_id, account_id, _, _ = extract_entities(
            "", "Order no. 4521", "Account ACC789 needs a refund."
        )
        self.assertEqual(order_id, "ORD-4521")
        self.assertEqual(account_id, "ACC-789")

    def test_high_value_refund_routes_to_senior_review(self):
        result = ingest_email(EmailInput(
            sender_name="Mina", sender_email="mina@example.com", subject="Refund request",
            body="Please refund the $1,500.00 payment for my canceled plan.",
        ), self.db)
        ticket = self.db.get(Ticket, result.ticket_id)
        self.assertEqual(ticket.category, DbCategory.refund)
        self.assertEqual(ticket.assigned_team, DbTeam.senior_review)

    def test_sample_inbox_has_offsets_duplicate_followups_and_overdue_ticket(self):
        sample_path = BACKEND / "sample_emails.json"
        samples = json.loads(sample_path.read_text(encoding="utf-8"))
        self.assertGreaterEqual(len(samples), 30)
        self.assertTrue(all(isinstance(sample.get("hours_ago"), (int, float)) for sample in samples))
        self.assertTrue(any(float(sample["hours_ago"]) >= 24 for sample in samples))

        result = load_sample_inbox(self.db)
        self.assertEqual(result.processed, len(samples))
        self.assertGreaterEqual(result.duplicates, 1)
        self.assertGreaterEqual(result.merged, 1)
        self.assertGreater(self.db.query(Ticket).filter(Ticket.is_overdue.is_(True)).count(), 0)


if __name__ == "__main__":
    unittest.main()
