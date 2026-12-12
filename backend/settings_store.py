"""Load the single persisted settings record, creating defaults on first use."""
from sqlalchemy.orm import Session

from database import AppSettings


def get_app_settings(db: Session) -> AppSettings:
    settings = db.query(AppSettings).filter(AppSettings.id == 1).first()
    if settings is None:
        settings = AppSettings(id=1)
        db.add(settings)
        db.commit()
        db.refresh(settings)
    return settings
