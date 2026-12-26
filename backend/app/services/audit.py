from sqlalchemy.orm import Session

from app.db.models import AuditLog, User


def add_audit_log(db: Session, actor: User | None, action: str, target: str, **detail) -> None:
    """Record who did what. The caller commits, so the log is saved with the change itself."""
    actor_id = actor.id if actor else None
    db.add(AuditLog(actor_id=actor_id, action=action, target=target[:200], detail=detail))
