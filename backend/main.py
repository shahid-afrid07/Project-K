"""FastAPI app with all routes from openapi.yaml."""
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Optional, List
import asyncio
import csv
import io
import json
from io import StringIO
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.encoders import jsonable_encoder
from sqlalchemy.orm import Session

from database import get_engine, init_db, get_session, Ticket, Email, SlaConfig
from schemas import (
    EmailInput,
    EmailTicketOut,
    IngestResult,
    BulkResult,
    TicketBase,
    TicketDetail,
    TicketUpdate,
    AiText,
    SlaConfig as SlaConfigSchema,
    Metrics,
    HealthResponse,
    ChatRequest,
    ChatResponse,
    RecurringIssue,
    AppSettings as AppSettingsSchema,
    Category,
    Urgency,
    Sentiment,
    Status,
    Team,
)

# Import module functions (will be implemented by teammates)
from ingest import ingest_email, bulk_upload, load_sample_inbox
from triage import classify_email, extract_entities
from thread_merge import find_or_create_ticket, merge_into_ticket
from sla import compute_deadline, check_sla_escalation
from routing import assign_team, reroute_open_tickets
from settings_store import get_app_settings
from ai import (
    generate_reply_draft,
    run_suggestion,
    chat_about_tickets,
    find_related_emails,
    OLLAMA_BASE_URL,
    OLLAMA_MODEL,
)
from bulk_processor import (
    create_job, get_job, list_jobs, update_job, submit_job, cancel_job,
    process_file_stream, JobStatus, ProcessingJob
)

engine = get_engine()
init_db(engine)


def get_db():
    db = get_session(engine)
    try:
        yield db
    finally:
        db.close()


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def format_utc(dt: datetime) -> str:
    """Return ISO 8601 UTC string ending in Z."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    yield
    # Shutdown


app = FastAPI(title="Project K API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- System ----------
@app.get("/api/health", response_model=HealthResponse, tags=["system"])
def health():
    """Check the API and the local model."""
    ollama_ok = False
    qwen_available = False
    try:
        import requests
        resp = requests.get(f"{OLLAMA_BASE_URL}/api/tags", timeout=2)
        ollama_ok = resp.status_code == 200
        if ollama_ok:
            models = resp.json().get("models", [])
            qwen_available = any(model.get("name", "").split(":latest")[0] == OLLAMA_MODEL for model in models)
    except Exception:
        pass
    return HealthResponse(api="ok", ollama=ollama_ok, qwen_model=OLLAMA_MODEL, qwen_available=qwen_available)


# ---------- Ingestion ----------
@app.post("/api/emails", response_model=IngestResult, tags=["ingestion"])
def ingest_single(email: EmailInput, db: Session = Depends(get_db)):
    """Ingest one pasted email."""
    # Reject empty emails
    has_content = False
    if email.raw_text and email.raw_text.strip():
        has_content = True
    if email.body and email.body.strip():
        has_content = True
    if email.subject and email.subject.strip():
        has_content = True
    if not has_content:
        raise HTTPException(status_code=422, detail="Email must have subject or body")
    return ingest_email(email, db)


@app.post("/api/emails/upload", response_model=BulkResult, tags=["ingestion"])
def upload_file(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Bulk upload a CSV or JSON file (synchronous, for small files)."""
    return bulk_upload(file, db)


# --- Live Bulk Processing (for large files) ---

@app.post("/api/emails/upload/live", tags=["ingestion"])
async def upload_file_live(file: UploadFile = File(...)):
    """
    Start live bulk processing for large files.
    Returns job ID immediately, use /api/emails/upload/progress/{job_id} for SSE updates.
    """
    content = await file.read()
    filename = file.filename or ""

    if filename.lower().endswith(".csv"):
        file_type = "csv"
    elif filename.lower().endswith(".json"):
        file_type = "json"
    else:
        raise HTTPException(status_code=400, detail="Unsupported file format. Use CSV or JSON.")

    # Count rows for progress tracking
    total_rows = 0
    try:
        if file_type == "csv":
            text = content.decode("utf-8")
            reader = csv.DictReader(StringIO(text))
            rows = list(reader)
            total_rows = len(rows)
        else:
            rows = json.loads(content.decode("utf-8"))
            total_rows = len(rows)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Parse error: {str(e)}")

    if total_rows == 0:
        raise HTTPException(status_code=400, detail="File contains no data rows")

    # Create job and start background processing
    job = create_job(filename, total_rows)
    submit_job(job.id, content, filename, file_type)

    return {"job_id": job.id, "total_rows": total_rows, "status": "started"}


@app.get("/api/emails/upload/progress/{job_id}", tags=["ingestion"])
async def upload_progress(job_id: str):
    """Server-Sent Events endpoint for live upload progress."""
    from fastapi.responses import StreamingResponse

    job = get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    async def event_generator():
        # Send initial state
        yield f"data: {json.dumps(job.to_dict())}\n\n"

        # If already completed/failed, return final state
        if job.status in [JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED]:
            return

        # Poll for updates - faster polling for responsive UI
        last_processed = job.processed
        poll_interval = 0.1  # 100ms for smooth progress
        while True:
            await asyncio.sleep(poll_interval)
            job = get_job(job_id)
            if not job:
                break

            # Only send update if progress changed
            if job.processed != last_processed or job.status in [JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED]:
                yield f"data: {json.dumps(job.to_dict())}\n\n"
                last_processed = job.processed

            if job.status in [JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED]:
                break

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.get("/api/emails/upload/jobs", tags=["ingestion"])
def list_upload_jobs():
    """List all upload jobs."""
    return [job.to_dict() for job in list_jobs()]


@app.get("/api/emails/upload/jobs/{job_id}", tags=["ingestion"])
def get_upload_job(job_id: str):
    """Get specific upload job status."""
    job = get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job.to_dict()


@app.delete("/api/emails/upload/jobs/{job_id}", tags=["ingestion"])
def cancel_upload_job(job_id: str):
    """Cancel a running upload job."""
    if cancel_job(job_id):
        return {"message": "Job cancelled"}
    raise HTTPException(status_code=400, detail="Job not found or cannot be cancelled")


@app.post("/api/emails/load-sample", response_model=BulkResult, tags=["ingestion"])
def load_sample(db: Session = Depends(get_db)):
    """Load the sample inbox."""
    return load_sample_inbox(db)


@app.get("/api/emails", response_model=List[EmailTicketOut], tags=["ingestion"])
def list_emails(
    open_only: bool = Query(False),
    overdue: Optional[bool] = Query(None),
    near_breach: bool = Query(False),
    duplicates_only: bool = Query(False),
    db: Session = Depends(get_db),
):
    """List email messages with the SLA details of their parent ticket."""
    check_sla_escalation(db)
    query = db.query(Email, Ticket).join(Ticket, Email.ticket_id == Ticket.id)

    if open_only:
        query = query.filter(Ticket.status != Status.resolved)
    if overdue is not None:
        query = query.filter(Ticket.is_overdue == overdue)
    if near_breach:
        query = query.filter(Ticket.is_escalated.is_(True), Ticket.is_overdue.is_(False))
    if duplicates_only:
        query = query.filter(Email.is_duplicate.is_(True))

    rows = query.order_by(Email.received_at.desc(), Email.id.desc()).all()
    return [
        {
            "id": email.id,
            "ticket_id": ticket.id,
            "sender_name": email.sender_name,
            "sender_email": email.sender_email,
            "subject": email.subject,
            "body": email.body,
            "received_at": email.received_at,
            "is_duplicate": email.is_duplicate,
            "ticket_subject": ticket.subject,
            "category": ticket.category,
            "urgency": ticket.urgency,
            "status": ticket.status,
            "assigned_team": ticket.assigned_team,
            "deadline": ticket.deadline,
            "seconds_left": ticket.seconds_left,
            "is_overdue": ticket.is_overdue,
            "is_escalated": ticket.is_escalated,
        }
        for email, ticket in rows
    ]


# ---------- Tickets ----------
@app.get("/api/tickets", response_model=List[TicketBase], tags=["tickets"])
def list_tickets(
    status: Optional[Status] = Query(None),
    category: Optional[Category] = Query(None),
    urgency: Optional[Urgency] = Query(None),
    overdue: Optional[bool] = Query(None),
    db: Session = Depends(get_db),
):
    """List tickets, most urgent and nearest deadline first."""
    # Run SLA checks on every request
    check_sla_escalation(db)

    query = db.query(Ticket)

    if status:
        query = query.filter(Ticket.status == status)
    if category:
        query = query.filter(Ticket.category == category)
    if urgency:
        query = query.filter(Ticket.urgency == urgency)
    if overdue is not None:
        query = query.filter(Ticket.is_overdue == overdue)

    # Order: most urgent first, then nearest deadline
    urgency_order = {Urgency.critical: 0, Urgency.high: 1, Urgency.medium: 2, Urgency.low: 3}
    tickets = query.all()
    far_future = datetime.max.replace(tzinfo=timezone.utc)
    def deadline_key(t):
        d = t.deadline
        if d is None:
            return far_future
        if d.tzinfo is None:
            d = d.replace(tzinfo=timezone.utc)
        return d.astimezone(timezone.utc)
    tickets.sort(key=lambda t: (urgency_order.get(t.urgency, 4), deadline_key(t)))

    return tickets


@app.get("/api/tickets/export", tags=["tickets"])
def export_tickets(format: str = Query(..., pattern="^(csv|json)$"), db: Session = Depends(get_db)):
    """Download tickets and their email threads as CSV or JSON."""
    check_sla_escalation(db)
    tickets = db.query(Ticket).order_by(Ticket.id).all()
    records = [TicketDetail.model_validate(ticket).model_dump(mode="json") for ticket in tickets]
    if format == "json":
        return Response(
            content=json.dumps(records, ensure_ascii=False),
            media_type="application/json",
            headers={"Content-Disposition": "attachment; filename=triaged-tickets.json"},
        )

    output = io.StringIO()
    fields = ["id", "sender_name", "sender_email", "subject", "category", "urgency", "assigned_team", "status", "deadline", "email_count", "emails"]
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    for record in records:
        writer.writerow({
            field: json.dumps(record["emails"], ensure_ascii=False) if field == "emails" else record.get(field)
            for field in fields
        })
    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=triaged-tickets.csv"},
    )


@app.get("/api/tickets/{ticket_id}", response_model=TicketDetail, tags=["tickets"])
def get_ticket(ticket_id: int, db: Session = Depends(get_db)):
    """One ticket with its full email thread."""
    check_sla_escalation(db)
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return ticket


@app.post("/api/demo/reset-inbox", tags=["system"])
def reset_inbox(db: Session = Depends(get_db)):
    """Remove ticket and email data while retaining SLA and application settings."""
    email_count = db.query(Email).delete(synchronize_session=False)
    ticket_count = db.query(Ticket).delete(synchronize_session=False)
    db.commit()
    return {"deleted_tickets": ticket_count, "deleted_emails": email_count}


@app.patch("/api/tickets/{ticket_id}", response_model=TicketBase, tags=["tickets"])
def update_ticket(ticket_id: int, update: TicketUpdate, db: Session = Depends(get_db)):
    """Edit status, labels, team or reply draft."""
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    # Validate status transitions
    if update.status and update.status != ticket.status:
        valid_next = {
            Status.new: [Status.draft_ready, Status.ticket_created, Status.resolved],
            Status.draft_ready: [Status.ticket_created, Status.resolved],
            Status.ticket_created: [Status.resolved],
            Status.resolved: [],  # can be reopened by follow-up
        }
        if update.status not in valid_next.get(ticket.status, []):
            raise HTTPException(status_code=409, detail="Status change not allowed")

    category_changed = update.category is not None and update.category != ticket.category
    urgency_changed = update.urgency is not None and update.urgency != ticket.urgency
    settings = get_app_settings(db) if category_changed else None

    if update.status:
        ticket.status = update.status
    if update.category:
        ticket.category = update.category
    if update.urgency:
        ticket.urgency = update.urgency
    if update.assigned_team:
        ticket.assigned_team = update.assigned_team
    if update.reply_draft is not None:
        ticket.reply_draft = update.reply_draft

    # Category/urgency edits can affect both routing and the SLA deadline.
    if category_changed or urgency_changed:
        from routing import apply_keyword_urgency, assign_team, _extract_refund_amount
        from sla import compute_deadline
        from database import SlaConfig

        sla = db.query(SlaConfig).first()
        if category_changed:
            thread_text = " ".join(email.body for email in db.query(Email).filter(Email.ticket_id == ticket.id).all())
            ticket.assigned_team = assign_team(
                ticket.category,
                ticket.order_id,
                ticket.account_id,
                refund_amount=_extract_refund_amount(thread_text),
                sla=sla,
                settings=settings,
                text=thread_text,
            )
            ticket.urgency = apply_keyword_urgency(thread_text, ticket.urgency, settings)

        if ticket.category == Category.spam:
            ticket.deadline = None
            ticket.seconds_left = None
            ticket.is_overdue = False
            ticket.is_escalated = False
        elif sla:
            first_email = db.query(Email).filter(Email.ticket_id == ticket.id).order_by(Email.received_at).first()
            first_email_time = first_email.received_at if first_email else ticket.created_at
            ticket.deadline = compute_deadline(ticket.category, first_email_time, sla, ticket.urgency)

    db.commit()
    db.refresh(ticket)
    return ticket


# ---------- AI ----------
@app.post("/api/tickets/{ticket_id}/reply-draft", response_model=AiText, tags=["ai"])
def create_reply_draft(ticket_id: int, db: Session = Depends(get_db)):
    """Generate a reply draft and move a New ticket to Draft Ready."""
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return generate_reply_draft(ticket, db)


@app.post("/api/tickets/{ticket_id}/suggestions/{action}", response_model=AiText, tags=["ai"])
def run_suggestion_endpoint(ticket_id: int, action: str, db: Session = Depends(get_db)):
    """Run one of the four default suggestions."""
    if action not in ["summarize", "draft_reply", "next_action", "related_emails"]:
        raise HTTPException(status_code=404, detail="Invalid action")
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return run_suggestion(ticket, action, db)


@app.post("/api/chat", response_model=ChatResponse, tags=["ai"])
def chat(request: ChatRequest, db: Session = Depends(get_db)):
    """Ask a question about the emails."""
    return chat_about_tickets(request.question, request.ticket_id, db)


# ---------- SLA ----------
@app.get("/api/sla", response_model=SlaConfigSchema, tags=["sla"])
def get_sla(db: Session = Depends(get_db)):
    """Read deadline settings."""
    config = db.query(SlaConfig).first()
    if not config:
        config = SlaConfig()
        db.add(config)
        db.commit()
        db.refresh(config)
    return config


@app.put("/api/sla", response_model=SlaConfigSchema, tags=["sla"])
def update_sla(config: SlaConfigSchema, db: Session = Depends(get_db)):
    """Change deadline settings and recalculate open tickets."""
    # Validate SLA values
    if config.critical_bug_hours <= 0 or config.bug_hours <= 0 or config.refund_hours <= 0 or config.inquiry_hours <= 0:
        raise HTTPException(status_code=422, detail="SLA hours must be positive")
    if config.warning_percent <= 0 or config.warning_percent >= 100:
        raise HTTPException(status_code=422, detail="Warning percent must be between 0 and 100")

    sla = db.query(SlaConfig).first()
    if not sla:
        sla = SlaConfig()
        db.add(sla)

    sla.critical_bug_hours = config.critical_bug_hours
    sla.bug_hours = config.bug_hours
    sla.refund_hours = config.refund_hours
    sla.inquiry_hours = config.inquiry_hours
    sla.warning_percent = config.warning_percent
    sla.senior_review_amount = config.senior_review_amount

    db.commit()
    db.refresh(sla)

    settings = get_app_settings(db)
    reroute_open_tickets(db, sla, settings)

    return sla


@app.get("/api/settings", response_model=AppSettingsSchema, tags=["system"])
def get_settings(db: Session = Depends(get_db)):
    """Read routing, threading, board, and AI settings."""
    return get_app_settings(db)


@app.put("/api/settings", response_model=AppSettingsSchema, tags=["system"])
def update_settings(config: AppSettingsSchema, db: Session = Depends(get_db)):
    """Save application settings and apply routing/SLA changes to open tickets."""
    settings = get_app_settings(db)
    values = config.model_dump(mode="json")
    for key, value in values.items():
        setattr(settings, key, value)
    db.commit()
    db.refresh(settings)
    sla = db.query(SlaConfig).first()
    reroute_open_tickets(db, sla, settings)
    return settings


# ---------- Analytics ----------
@app.get("/api/metrics", response_model=Metrics, tags=["analytics"])
def get_metrics(db: Session = Depends(get_db)):
    """Live dashboard counts."""
    check_sla_escalation(db)

    tickets = db.query(Ticket).all()
    total = len(tickets)
    open_tickets = sum(1 for t in tickets if t.status != Status.resolved)
    overdue = sum(1 for t in tickets if t.is_overdue)
    near_breach = sum(1 for t in tickets if t.is_escalated and not t.is_overdue)
    duplicates_blocked = db.query(Email).filter(Email.is_duplicate == True).count()

    by_category: dict = {}
    by_urgency: dict = {}
    by_status: dict = {}

    for t in tickets:
        by_category[t.category.value] = by_category.get(t.category.value, 0) + 1
        by_urgency[t.urgency.value] = by_urgency.get(t.urgency.value, 0) + 1
        by_status[t.status.value] = by_status.get(t.status.value, 0) + 1

    return Metrics(
        total_tickets=total,
        open_tickets=open_tickets,
        overdue=overdue,
        near_breach=near_breach,
        duplicates_blocked=duplicates_blocked,
        by_category=by_category,
        by_urgency=by_urgency,
        by_status=by_status,
    )


@app.get("/api/analytics/recurring-issues", response_model=List[RecurringIssue], tags=["analytics"])
def get_recurring_issues(db: Session = Depends(get_db)):
    """Similar issues reported by different customers."""
    # Placeholder - implemented in ai.py
    return find_related_emails(db)
