import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import main
from database import Base


class SettingsApiTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.Session = sessionmaker(bind=self.engine, expire_on_commit=False)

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
        self.engine.dispose()

    def settings_payload(self, **updates):
        payload = {
            "category_routes": {"bug": "tech", "refund": "finance", "inquiry": "support", "spam": "none"},
            "keyword_rules": [],
            "subject_similarity_threshold": 85,
            "body_similarity_threshold": 70,
            "reopen_resolved_on_followup": True,
            "hide_spam_from_board": False,
            "auto_refresh_seconds": 15,
            "auto_generate_reply_drafts": False,
        }
        payload.update(updates)
        return payload

    def test_senior_review_amount_update_reroutes_open_refund(self):
        ingested = self.client.post("/api/emails", json={
            "sender_email": "refund-settings@example.com",
            "subject": "Refund request",
            "body": "Please refund my purchase of $1200 because the item arrived damaged.",
        })
        self.assertEqual(ingested.status_code, 200)
        ticket_id = ingested.json()["ticket_id"]
        self.assertEqual(self.client.get(f"/api/tickets/{ticket_id}").json()["assigned_team"], "senior_review")

        updated = self.client.put("/api/sla", json={
            "critical_bug_hours": 4,
            "bug_hours": 24,
            "refund_hours": 24,
            "inquiry_hours": 48,
            "warning_percent": 25,
            "senior_review_amount": 2000,
        })
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["senior_review_amount"], 2000)
        self.assertEqual(self.client.get(f"/api/tickets/{ticket_id}").json()["assigned_team"], "finance")

    def test_keyword_routing_rule_routes_and_escalates(self):
        settings = self.settings_payload(keyword_rules=[{
            "keywords": ["chargeback", "lawyer"],
            "team": "senior_review",
            "urgency": "critical",
        }])
        saved = self.client.put("/api/settings", json=settings)
        self.assertEqual(saved.status_code, 200)

        ingested = self.client.post("/api/emails", json={
            "sender_email": "routing-settings@example.com",
            "subject": "Urgent account help",
            "body": "Please send this chargeback concern to your team for review.",
        })
        self.assertEqual(ingested.status_code, 200)
        ticket = self.client.get(f"/api/tickets/{ingested.json()['ticket_id']}").json()
        self.assertEqual(ticket["assigned_team"], "senior_review")
        self.assertEqual(ticket["urgency"], "critical")

    def test_threading_threshold_settings_are_used_for_new_emails(self):
        saved = self.client.put("/api/settings", json=self.settings_payload(
            subject_similarity_threshold=100,
            body_similarity_threshold=100,
        ))
        self.assertEqual(saved.status_code, 200)
        self.assertEqual(saved.json()["subject_similarity_threshold"], 100)

        first = self.client.post("/api/emails", json={
            "sender_email": "thread-settings@example.com",
            "subject": "Invoice page issue",
            "body": "My receipt export is unavailable and blocks the finance report for our monthly close.",
        }).json()
        second = self.client.post("/api/emails", json={
            "sender_email": "thread-settings@example.com",
            "subject": "Invoice page issues",
            "body": "The delivery tracker stopped updating and I cannot find the package sent last week.",
        }).json()
        self.assertEqual(first["outcome"], "created")
        self.assertEqual(second["outcome"], "created")
        self.assertNotEqual(first["ticket_id"], second["ticket_id"])

    def test_reset_inbox_keeps_settings(self):
        custom_settings = self.settings_payload(hide_spam_from_board=True, auto_refresh_seconds=30)
        self.assertEqual(self.client.put("/api/settings", json=custom_settings).status_code, 200)
        self.assertEqual(self.client.post("/api/emails", json={
            "sender_email": "reset-settings@example.com",
            "subject": "Account question",
            "body": "Please explain how I can update my account profile.",
        }).status_code, 200)

        reset = self.client.post("/api/demo/reset-inbox")
        self.assertEqual(reset.status_code, 200)
        self.assertGreaterEqual(reset.json()["deleted_tickets"], 1)
        self.assertEqual(self.client.get("/api/tickets").json(), [])
        saved_settings = self.client.get("/api/settings").json()
        self.assertTrue(saved_settings["hide_spam_from_board"])
        self.assertEqual(saved_settings["auto_refresh_seconds"], 30)

    def test_ticket_export_supports_csv_and_json(self):
        self.client.post("/api/emails", json={
            "sender_email": "export-settings@example.com",
            "subject": "Account question",
            "body": "Please explain how I can update my account profile.",
        })
        csv_response = self.client.get("/api/tickets/export?format=csv")
        json_response = self.client.get("/api/tickets/export?format=json")
        self.assertEqual(csv_response.status_code, 200)
        self.assertIn("text/csv", csv_response.headers["content-type"])
        self.assertIn("subject", csv_response.text)
        self.assertEqual(json_response.status_code, 200)
        self.assertEqual(len(json_response.json()), 1)
        self.assertEqual(json_response.json()[0]["emails"][0]["sender_email"], "export-settings@example.com")

    def test_health_and_auto_draft_fallback_work_with_ollama_off(self):
        with patch("requests.get", side_effect=ConnectionError("Ollama is offline")):
            health = self.client.get("/api/health").json()
        self.assertEqual(health["api"], "ok")
        self.assertFalse(health["ollama"])
        self.assertFalse(health["qwen_available"])

        settings = self.client.put("/api/settings", json=self.settings_payload(auto_generate_reply_drafts=True))
        self.assertEqual(settings.status_code, 200)
        with patch("ai._generate_text", return_value=(None, True)):
            ingested = self.client.post("/api/emails", json={
                "sender_email": "offline-ai@example.com",
                "subject": "Question about my subscription",
                "body": "Please explain how I can update my subscription plan.",
            })
        self.assertEqual(ingested.status_code, 200)
        ticket = self.client.get(f"/api/tickets/{ingested.json()['ticket_id']}").json()
        self.assertTrue(ticket["reply_draft"])
        self.assertEqual(ticket["status"], "draft_ready")


if __name__ == "__main__":
    unittest.main()
