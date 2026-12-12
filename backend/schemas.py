"""Pydantic request/response models matching openapi.yaml."""
from datetime import datetime, timezone
from enum import Enum
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, EmailStr, ConfigDict, field_serializer, model_validator
import re


def _serialize_utc(dt: Optional[datetime]) -> Optional[str]:
    """Serialize datetime as ISO 8601 UTC string ending in Z."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


class Category(str, Enum):
    bug = "bug"
    refund = "refund"
    inquiry = "inquiry"
    spam = "spam"


class Urgency(str, Enum):
    critical = "critical"
    high = "high"
    medium = "medium"
    low = "low"


class Sentiment(str, Enum):
    angry = "angry"
    neutral = "neutral"
    happy = "happy"


class Status(str, Enum):
    new = "new"
    draft_ready = "draft_ready"
    ticket_created = "ticket_created"
    resolved = "resolved"


class Team(str, Enum):
    tech = "tech"
    finance = "finance"
    support = "support"
    senior_review = "senior_review"
    none = "none"


class EmailInput(BaseModel):
    raw_text: Optional[str] = None
    sender_name: Optional[str] = None
    sender_email: Optional[EmailStr] = None
    subject: Optional[str] = None
    body: Optional[str] = None
    received_at: Optional[datetime] = None

    @model_validator(mode="after")
    def require_email_content(self):
        if (self.subject and self.subject.strip()) or (self.body and self.body.strip()):
            return self
        if self.raw_text and self.raw_text.strip():
            if any(re.match(r"^\s*subject:\s*\S+", line, re.IGNORECASE) for line in self.raw_text.splitlines()):
                return self
            lines = [
                line for line in self.raw_text.splitlines()
                if not re.match(r"^\s*(from|to|cc|bcc|date|sent|subject|reply-to):", line, re.IGNORECASE)
            ]
            if any(line.strip() for line in lines):
                return self
        raise ValueError("Email must contain a subject or body")


class EmailOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ticket_id: int
    sender_name: str
    sender_email: str
    subject: str
    body: str
    received_at: datetime
    is_duplicate: bool

    _serialize_received_at = field_serializer("received_at", when_used="json")(_serialize_utc)


class EmailTicketOut(EmailOut):
    """An email with the SLA and status of the ticket thread it belongs to."""

    ticket_subject: str
    category: Category
    urgency: Urgency
    status: Status
    assigned_team: Team
    deadline: Optional[datetime] = None
    seconds_left: Optional[int] = None
    is_overdue: bool
    is_escalated: bool

    _serialize_deadline = field_serializer("deadline", when_used="json")(_serialize_utc)


class IngestResult(BaseModel):
    outcome: str  # created, merged, duplicate
    ticket_id: int
    reason: str


class BulkResult(BaseModel):
    processed: int
    created: int
    merged: int
    duplicates: int
    errors: List[str]
    ticket_ids: List[int] = Field(default_factory=list)


class TicketBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sender_name: str
    sender_email: str
    subject: str
    category: Category
    confidence: float
    reason_tags: List[str]
    urgency: Urgency
    sentiment: Sentiment
    order_id: Optional[str] = None
    account_id: Optional[str] = None
    summary: str
    requested_action: str
    status: Status
    assigned_team: Team
    deadline: Optional[datetime] = None
    seconds_left: Optional[int] = None
    is_overdue: bool
    is_escalated: bool
    email_count: int
    reply_draft: Optional[str] = None

    _serialize_deadline = field_serializer("deadline", when_used="json")(_serialize_utc)


class TicketDetail(TicketBase):
    emails: List[EmailOut]


class TicketUpdate(BaseModel):
    status: Optional[Status] = None
    category: Optional[Category] = None
    urgency: Optional[Urgency] = None
    assigned_team: Optional[Team] = None
    reply_draft: Optional[str] = None


class AiText(BaseModel):
    text: str
    used_fallback: bool


class SlaConfig(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    critical_bug_hours: float = Field(default=4.0, gt=0, allow_inf_nan=False)
    bug_hours: float = Field(default=24.0, gt=0, allow_inf_nan=False)
    refund_hours: float = Field(default=24.0, gt=0, allow_inf_nan=False)
    inquiry_hours: float = Field(default=48.0, gt=0, allow_inf_nan=False)
    warning_percent: float = Field(default=25.0, gt=0, lt=100, allow_inf_nan=False)
    senior_review_amount: float = Field(default=1000.0, gt=0, allow_inf_nan=False)


class KeywordRoutingRule(BaseModel):
    keywords: List[str] = Field(min_length=1)
    team: Team
    urgency: Optional[Urgency] = None

    @model_validator(mode="after")
    def require_nonempty_keywords(self):
        if any(not keyword.strip() for keyword in self.keywords):
            raise ValueError("Routing keywords cannot be empty")
        if self.urgency not in (None, Urgency.critical):
            raise ValueError("Keyword rules can optionally raise urgency to critical")
        return self


class AppSettings(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    category_routes: Dict[Category, Team] = Field(default_factory=lambda: {
        Category.bug: Team.tech,
        Category.refund: Team.finance,
        Category.inquiry: Team.support,
        Category.spam: Team.none,
    })
    keyword_rules: List[KeywordRoutingRule] = Field(default_factory=list)
    subject_similarity_threshold: float = Field(default=85.0, ge=0, le=100, allow_inf_nan=False)
    body_similarity_threshold: float = Field(default=70.0, ge=0, le=100, allow_inf_nan=False)
    reopen_resolved_on_followup: bool = True
    hide_spam_from_board: bool = False
    auto_refresh_seconds: int = Field(default=15, ge=0, le=30)
    auto_generate_reply_drafts: bool = False

    @model_validator(mode="after")
    def validate_refresh_interval(self):
        if self.auto_refresh_seconds not in (0, 15, 30):
            raise ValueError("Auto-refresh must be Off, 15, or 30 seconds")
        return self


class Metrics(BaseModel):
    total_tickets: int
    open_tickets: int
    overdue: int
    near_breach: int
    duplicates_blocked: int
    by_category: Dict[str, int]
    by_urgency: Dict[str, int]
    by_status: Dict[str, int]


class HealthResponse(BaseModel):
    api: str
    ollama: bool
    qwen_model: str = "qwen2.5:3b"
    qwen_available: bool = False


class ChatRequest(BaseModel):
    question: str
    ticket_id: Optional[int] = None


class ChatResponse(BaseModel):
    answer: str
    ticket_ids: List[int]


class RecurringIssue(BaseModel):
    title: str
    customer_count: int
    ticket_ids: List[int]


class JobStatus(str, Enum):
    pending = "pending"
    processing = "processing"
    completed = "completed"
    failed = "failed"
    cancelled = "cancelled"


class UploadJob(BaseModel):
    id: str
    filename: str
    total_rows: int
    processed: int
    created: int
    merged: int
    duplicates: int
    errors: List[str]
    status: JobStatus
    created_at: str
    started_at: Optional[str] = None
    completed_at: Optional[str] = None
    error_message: Optional[str] = None
    progress_percent: float


class LiveUploadResponse(BaseModel):
    job_id: str
    total_rows: int
    status: str
