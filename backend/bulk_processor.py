"""Enhanced bulk email processing with live progress tracking."""
import csv
import json
import uuid
from io import StringIO, BytesIO
from typing import List, Dict, Any, Optional, AsyncGenerator
from datetime import datetime, timezone
from dataclasses import dataclass, asdict
from enum import Enum
import asyncio
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy.orm import Session

from database import get_session, get_engine, Email, Ticket
from schemas import EmailInput, IngestResult, BulkResult
from ingest import ingest_email, _normalize_received_at
from sla import check_sla_escalation


class JobStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


@dataclass
class ProcessingJob:
    id: str
    filename: str
    total_rows: int
    processed: int = 0
    created: int = 0
    merged: int = 0
    duplicates: int = 0
    errors: List[str] = None
    # Category breakdown for created tickets
    category_breakdown: Dict[str, int] = None
    status: JobStatus = JobStatus.PENDING
    created_at: datetime = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    error_message: Optional[str] = None

    def __post_init__(self):
        if self.errors is None:
            self.errors = []
        if self.category_breakdown is None:
            self.category_breakdown = {}
        if self.created_at is None:
            self.created_at = datetime.now(timezone.utc)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "filename": self.filename,
            "total_rows": self.total_rows,
            "processed": self.processed,
            "created": self.created,
            "merged": self.merged,
            "duplicates": self.duplicates,
            "errors": self.errors,
            "category_breakdown": self.category_breakdown,
            "status": self.status.value,
            "created_at": self.created_at.isoformat().replace("+00:00", "Z"),
            "started_at": self.started_at.isoformat().replace("+00:00", "Z") if self.started_at else None,
            "completed_at": self.completed_at.isoformat().replace("+00:00", "Z") if self.completed_at else None,
            "error_message": self.error_message,
            "progress_percent": round((self.processed / self.total_rows * 100) if self.total_rows > 0 else 0, 1)
        }


# In-memory job store (use Redis in production)
_jobs: Dict[str, ProcessingJob] = {}
_executor = ThreadPoolExecutor(max_workers=2)


def create_job(filename: str, total_rows: int) -> ProcessingJob:
    """Create a new processing job."""
    job = ProcessingJob(
        id=str(uuid.uuid4())[:8],
        filename=filename,
        total_rows=total_rows
    )
    _jobs[job.id] = job
    return job


def get_job(job_id: str) -> Optional[ProcessingJob]:
    """Get job by ID."""
    return _jobs.get(job_id)


def list_jobs() -> List[ProcessingJob]:
    """List all jobs, newest first."""
    return sorted(_jobs.values(), key=lambda j: j.created_at, reverse=True)


def update_job(job_id: str, **kwargs) -> Optional[ProcessingJob]:
    """Update job fields."""
    job = _jobs.get(job_id)
    if job:
        for key, value in kwargs.items():
            if hasattr(job, key):
                setattr(job, key, value)
    return job


def process_csv_chunk(rows: List[Dict], db: Session, job_id: str) -> Dict[str, Any]:
    """Process a chunk of CSV rows."""
    results = {"created": 0, "merged": 0, "duplicates": 0, "errors": 0, "categories": {}}

    for row in rows:
        job = _jobs.get(job_id)
        if not job or job.status == JobStatus.CANCELLED:
            break

        try:
            email_input = EmailInput(
                sender_name=row.get("sender_name"),
                sender_email=row.get("sender_email"),
                subject=row.get("subject"),
                body=row.get("body"),
                received_at=_normalize_received_at(row.get("received_at")) if row.get("received_at") else None,
            )
            result = ingest_email(email_input, db)

            if result.outcome == "created":
                results["created"] += 1
                # Get category of created ticket
                ticket = db.get(Ticket, result.ticket_id)
                if ticket:
                    cat = ticket.category
                    results["categories"][cat] = results["categories"].get(cat, 0) + 1
            elif result.outcome == "merged":
                results["merged"] += 1
            elif result.outcome == "duplicate":
                results["duplicates"] += 1

        except Exception as e:
            results["errors"] += 1
            job.errors.append(f"Row {job.processed + 1}: {str(e)}")

        job.processed += 1

    return results


def process_json_chunk(rows: List[Dict], db: Session, job_id: str) -> Dict[str, int]:
    """Process a chunk of JSON rows."""
    return process_csv_chunk(rows, db, job_id)


def process_file_background(job_id: str, file_content: bytes, filename: str, file_type: str):
    """Background task to process uploaded file."""
    job = _jobs.get(job_id)
    if not job:
        return

    job.status = JobStatus.PROCESSING
    job.started_at = datetime.now(timezone.utc)

    db = get_session(get_engine())

    try:
        if file_type == "csv":
            text = file_content.decode("utf-8")
            reader = csv.DictReader(StringIO(text))
            rows = list(reader)
        elif file_type == "json":
            rows = json.loads(file_content.decode("utf-8"))
        else:
            raise ValueError("Unsupported file format")

        job.total_rows = len(rows)

        # Process in chunks for large files
        CHUNK_SIZE = 50
        total_created = 0
        total_merged = 0
        total_duplicates = 0

        for i in range(0, len(rows), CHUNK_SIZE):
            job = _jobs.get(job_id)
            if not job or job.status == JobStatus.CANCELLED:
                job.status = JobStatus.CANCELLED
                break

            chunk = rows[i:i + CHUNK_SIZE]

            if file_type == "csv":
                chunk_results = process_csv_chunk(chunk, db, job_id)
            else:
                chunk_results = process_json_chunk(chunk, db, job_id)

            total_created += chunk_results["created"]
            total_merged += chunk_results["merged"]
            total_duplicates += chunk_results["duplicates"]

            # Update category breakdown
            for cat, count in chunk_results.get("categories", {}).items():
                job.category_breakdown[cat] = job.category_breakdown.get(cat, 0) + count

            # Update job progress
            update_job(job_id,
                processed=job.processed,
                created=total_created,
                merged=total_merged,
                duplicates=total_duplicates,
                errors=job.errors,
                category_breakdown=job.category_breakdown
            )

            # Small delay to allow progress updates to be visible
            import time
            time.sleep(0.01)

        # Final SLA check
        check_sla_escalation(db)

        job = _jobs.get(job_id)
        if job and job.status != JobStatus.CANCELLED:
            job.status = JobStatus.COMPLETED
            job.completed_at = datetime.now(timezone.utc)
            job.processed = job.total_rows
            job.created = total_created
            job.merged = total_merged
            job.duplicates = total_duplicates

    except Exception as e:
        job = _jobs.get(job_id)
        if job:
            job.status = JobStatus.FAILED
            job.error_message = str(e)
            job.completed_at = datetime.now(timezone.utc)
    finally:
        db.close()


async def process_file_stream(job_id: str, file_content: bytes, filename: str, file_type: str) -> AsyncGenerator[Dict, None]:
    """Process file and yield progress updates via async generator."""
    job = _jobs.get(job_id)
    if not job:
        yield {"error": "Job not found"}
        return

    job.status = JobStatus.PROCESSING
    job.started_at = datetime.now(timezone.utc)

    db = get_session(get_engine())

    try:
        if file_type == "csv":
            text = file_content.decode("utf-8")
            reader = csv.DictReader(StringIO(text))
            rows = list(reader)
        elif file_type == "json":
            rows = json.loads(file_content.decode("utf-8"))
        else:
            raise ValueError("Unsupported file format")

        job.total_rows = len(rows)
        yield job.to_dict()

        CHUNK_SIZE = 50
        total_created = 0
        total_merged = 0
        total_duplicates = 0

        for i in range(0, len(rows), CHUNK_SIZE):
            job = _jobs.get(job_id)
            if not job or job.status == JobStatus.CANCELLED:
                job.status = JobStatus.CANCELLED
                yield job.to_dict()
                break

            chunk = rows[i:i + CHUNK_SIZE]

            if file_type == "csv":
                chunk_results = process_csv_chunk(chunk, db, job_id)
            else:
                chunk_results = process_json_chunk(chunk, db, job_id)

            total_created += chunk_results["created"]
            total_merged += chunk_results["merged"]
            total_duplicates += chunk_results["duplicates"]

            # Update category breakdown
            for cat, count in chunk_results.get("categories", {}).items():
                job.category_breakdown[cat] = job.category_breakdown.get(cat, 0) + count

            yield update_job(job_id,
                processed=job.processed,
                created=total_created,
                merged=total_merged,
                duplicates=total_duplicates,
                errors=job.errors,
                category_breakdown=job.category_breakdown
            ).to_dict()

            # Yield control to allow streaming
            await asyncio.sleep(0)

        check_sla_escalation(db)

        job = _jobs.get(job_id)
        if job and job.status != JobStatus.CANCELLED:
            job.status = JobStatus.COMPLETED
            job.completed_at = datetime.now(timezone.utc)
            job.processed = job.total_rows
            job.created = total_created
            job.merged = total_merged
            job.duplicates = total_duplicates
            yield job.to_dict()

    except Exception as e:
        job = _jobs.get(job_id)
        if job:
            job.status = JobStatus.FAILED
            job.error_message = str(e)
            job.completed_at = datetime.now(timezone.utc)
            yield job.to_dict()
    finally:
        db.close()


def submit_job(job_id: str, file_content: bytes, filename: str, file_type: str):
    """Submit job to thread pool for background processing."""
    _executor.submit(process_file_background, job_id, file_content, filename, file_type)


def cancel_job(job_id: str) -> bool:
    """Cancel a processing job."""
    job = _jobs.get(job_id)
    if job and job.status in [JobStatus.PENDING, JobStatus.PROCESSING]:
        job.status = JobStatus.CANCELLED
        return True
    return False


def cleanup_old_jobs(max_age_hours: int = 24):
    """Remove completed jobs older than max_age_hours."""
    now = datetime.now(timezone.utc)
    to_remove = []
    for job_id, job in _jobs.items():
        if job.status in [JobStatus.COMPLETED, JobStatus.FAILED, JobStatus.CANCELLED]:
            if job.completed_at:
                age = (now - job.completed_at).total_seconds() / 3600
                if age > max_age_hours:
                    to_remove.append(job_id)
    for job_id in to_remove:
        del _jobs[job_id]