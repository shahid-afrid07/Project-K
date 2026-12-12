"""SQLAlchemy models and database setup."""
from datetime import datetime
from enum import Enum as PyEnum
from typing import Optional

from sqlalchemy import (
    Column,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    Boolean,
    Float,
    func,
    JSON,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Category(str, PyEnum):
    bug = "bug"
    refund = "refund"
    inquiry = "inquiry"
    spam = "spam"


class Urgency(str, PyEnum):
    critical = "critical"
    high = "high"
    medium = "medium"
    low = "low"


class Sentiment(str, PyEnum):
    angry = "angry"
    neutral = "neutral"
    happy = "happy"


class Status(str, PyEnum):
    new = "new"
    draft_ready = "draft_ready"
    ticket_created = "ticket_created"
    resolved = "resolved"


class Team(str, PyEnum):
    tech = "tech"
    finance = "finance"
    support = "support"
    senior_review = "senior_review"
    none = "none"


class Ticket(Base):
    __tablename__ = "tickets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sender_name: Mapped[str] = mapped_column(String(255))
    sender_email: Mapped[str] = mapped_column(String(255), index=True)
    subject: Mapped[str] = mapped_column(String(500))
    category: Mapped[Category] = mapped_column(Enum(Category), default=Category.inquiry)
    confidence: Mapped[float] = mapped_column(Float, default=0.0)
    reason_tags: Mapped[list] = mapped_column(JSON, default=list)
    urgency: Mapped[Urgency] = mapped_column(Enum(Urgency), default=Urgency.low)
    sentiment: Mapped[Sentiment] = mapped_column(Enum(Sentiment), default=Sentiment.neutral)
    order_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    account_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    summary: Mapped[str] = mapped_column(Text, default="")
    requested_action: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[Status] = mapped_column(Enum(Status), default=Status.new, index=True)
    assigned_team: Mapped[Team] = mapped_column(Enum(Team), default=Team.none)
    deadline: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    seconds_left: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    is_overdue: Mapped[bool] = mapped_column(Boolean, default=False)
    is_escalated: Mapped[bool] = mapped_column(Boolean, default=False)
    email_count: Mapped[int] = mapped_column(Integer, default=1)
    reply_draft: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    emails: Mapped[list["Email"]] = relationship(
        "Email", back_populates="ticket", cascade="all, delete-orphan", order_by="Email.received_at"
    )


class Email(Base):
    __tablename__ = "emails"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ticket_id: Mapped[int] = mapped_column(Integer, ForeignKey("tickets.id"), index=True)
    sender_name: Mapped[str] = mapped_column(String(255))
    sender_email: Mapped[str] = mapped_column(String(255))
    subject: Mapped[str] = mapped_column(String(500))
    body: Mapped[str] = mapped_column(Text)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    is_duplicate: Mapped[bool] = mapped_column(Boolean, default=False)
    cleaned_body_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)

    ticket: Mapped["Ticket"] = relationship("Ticket", back_populates="emails")


class SlaConfig(Base):
    __tablename__ = "sla_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    critical_bug_hours: Mapped[float] = mapped_column(Float, default=4.0)
    bug_hours: Mapped[float] = mapped_column(Float, default=24.0)
    refund_hours: Mapped[float] = mapped_column(Float, default=24.0)
    inquiry_hours: Mapped[float] = mapped_column(Float, default=48.0)
    warning_percent: Mapped[float] = mapped_column(Float, default=25.0)
    senior_review_amount: Mapped[float] = mapped_column(Float, default=1000.0)  # configurable threshold
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class AppSettings(Base):
    __tablename__ = "app_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    category_routes: Mapped[dict] = mapped_column(JSON, default=lambda: {
        "bug": "tech", "refund": "finance", "inquiry": "support", "spam": "none"
    })
    keyword_rules: Mapped[list] = mapped_column(JSON, default=list)
    subject_similarity_threshold: Mapped[float] = mapped_column(Float, default=85.0)
    body_similarity_threshold: Mapped[float] = mapped_column(Float, default=70.0)
    reopen_resolved_on_followup: Mapped[bool] = mapped_column(Boolean, default=True)
    hide_spam_from_board: Mapped[bool] = mapped_column(Boolean, default=False)
    auto_refresh_seconds: Mapped[int] = mapped_column(Integer, default=15)
    auto_generate_reply_drafts: Mapped[bool] = mapped_column(Boolean, default=False)


def get_engine(db_path: str = "sqlite:///./project_k.db"):
    from sqlalchemy import create_engine
    return create_engine(db_path, connect_args={"check_same_thread": False})


def init_db(engine):
    Base.metadata.create_all(engine)
    # Ensure default SLA config exists
    from sqlalchemy.orm import Session
    with Session(engine) as session:
        if not session.query(SlaConfig).first():
            session.add(SlaConfig())
            session.commit()


def get_session(engine):
    from sqlalchemy.orm import Session
    return Session(engine)
