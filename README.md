# Project K: Smart Email Triage and Action Board

HackIgnite 1.0, PS01. A web app that turns a mixed support inbox into a prioritised action board.

## Features

Mandatory (build first):

- [ ] Email ingestion: paste, CSV/JSON upload, Load Sample Inbox
- [ ] Classification (Bug, Refund, Inquiry, Spam) with confidence and reason tags
- [ ] Urgency and sentiment scoring, auto-sorted queue
- [ ] Extraction: sender, order/account ID, summary, requested action
- [ ] Threading and duplicate prevention
- [ ] SLA deadlines, countdown, overdue flag, auto-escalation
- [ ] Action board (New, Draft Ready, Ticket Created, Resolved), editable drafts, live metrics

Extras (only after the above works):

- [ ] AI reply generation
- [ ] Smart ticket routing
- [ ] Four default suggestions
- [ ] Recurring issue analytics
- [ ] AI chatbot

## Tech stack

| Part | Tool |
|---|---|
| Frontend | React + Vite, Tailwind CSS, Recharts, Axios |
| Backend | Python, FastAPI |
| Database | SQLite, SQLAlchemy |
| Triage | scikit-learn, vaderSentiment, RapidFuzz, regex rules |
| AI | Ollama, `qwen2.5:3b` (runs locally) |

## Project structure

```text
project-k/
├── README.md
├── AI_INSTRUCTIONS.md
├── openapi.yaml
├── .gitignore
├── backend/
│   ├── main.py              # FastAPI app and routes
│   ├── database.py          # SQLite tables
│   ├── schemas.py           # request and response models
│   ├── ingest.py            # paste, CSV, JSON parsing
│   ├── triage.py            # category, urgency, sentiment, extraction
│   ├── thread_merge.py      # follow-ups and duplicates
│   ├── sla.py               # deadlines and escalation
│   ├── routing.py           # team assignment
│   ├── ai.py                # Ollama calls
│   ├── sample_emails.json
│   ├── training_data.csv    # labelled emails: text,category
│   └── tests/
│       └── test_threading.py
└── frontend/
    ├── vite.config.js
    └── src/
        ├── api.js
        ├── App.jsx
        ├── pages/           # Board, Dashboard
        └── components/      # IngestPanel, TicketCard, TicketDrawer, Countdown, Chat
```

## Setup

Needs Python, Node.js (recent LTS) and [Ollama](https://ollama.com/download).

```bash
# Model
ollama pull qwen2.5:3b

# Backend
cd backend
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install fastapi "uvicorn[standard]" sqlalchemy python-multipart scikit-learn rapidfuzz vaderSentiment requests
uvicorn main:app --reload --port 8000

# Frontend (second terminal, after the first-time step below)
cd frontend
npm run dev
```

First-time frontend creation (run once, in the project root):

```bash
npm create vite@latest frontend -- --template react
cd frontend
npm install
npm install axios recharts tailwindcss @tailwindcss/vite
```

`frontend/vite.config.js` (forwards API calls, so no CORS setup is needed):

```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { '/api': 'http://localhost:8000' } },
})
```

Add `@import "tailwindcss";` to the top of `src/index.css`. In the frontend, use `/api` as the base URL.

`.gitignore`:

```text
venv/
node_modules/
__pycache__/
*.db
.env
```

## Upload format

CSV header (JSON uses the same keys, as a list of objects):

```csv
sender_name,sender_email,subject,body,received_at
Asha,asha@example.com,Charged twice,"I was charged twice for ORD-4521. Please refund.",2026-12-12T08:00:00Z
```

## Team split (4 people)

| Person | Owns |
|---|---|
| 1 | `database.py`, `main.py`, `ingest.py`, `sla.py` |
| 2 | `triage.py`, `thread_merge.py`, `routing.py`, tests |
| 3 | React board, ticket view, dashboard |
| 4 | `ai.py`, sample and training data, demo script |

With 3 people, share person 4's work between persons 1 and 2.

## Demo script

1. Load Sample Inbox and show the sorted queue.
2. Paste a follow-up email: it joins the same ticket and urgency rises.
3. Paste the same email again: blocked as a duplicate.
4. Show a ticket near or past its deadline being escalated.
5. Generate a reply, edit it, and move the ticket to Resolved.
