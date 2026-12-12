# Project K

Smart Email Triage and Action Board for HackIgnite 1.0, PS01.

Project K helps support teams organize incoming emails into prioritized tickets and track response deadlines.

## What you can do

- Paste emails or import a CSV/JSON inbox
- Categorize issues and view urgency and sentiment
- Keep follow-up emails together and block duplicates
- Track ticket status and response deadlines
- Generate reply drafts

## Run the backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Open the interactive API docs at [http://localhost:8000/docs](http://localhost:8000/docs).

The API contract is in `openapi.yaml`. See `AI_INSTRUCTIONS.md` for project requirements.
