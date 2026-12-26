import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Response
from sqlalchemy import func, select, update

from app.api.auth import send_session
from app.api.deps import CurrentUser, Db, PageParams, paginate
from app.api.schemas import NotificationPage, PasswordIn, ProfileIn, SessionOut, UserOut
from app.core.cache import check_rate_limit
from app.db.models import Notification
from app.services import auth

router = APIRouter(tags=["Account"])


@router.get("/me", response_model=UserOut)
def read_me(user: CurrentUser):
    return user


@router.patch("/me", response_model=UserOut)
def update_me(body: ProfileIn, user: CurrentUser, db: Db):
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(user, field, value)
    db.commit()
    return user


@router.post("/me/password", response_model=SessionOut)
def change_password(body: PasswordIn, user: CurrentUser, response: Response, db: Db):
    """Changes the password, signs out every other device and starts a new session here."""
    check_rate_limit(f"password:{user.id}", 5, 60)
    return send_session(
        response, auth.change_password(db, user, body.current_password, body.new_password)
    )


@router.get("/notifications", response_model=NotificationPage)
def list_notifications(user: CurrentUser, db: Db, paging: PageParams, unread_only: bool = False):
    mine = select(Notification).where(Notification.user_id == user.id)
    unread = mine.where(Notification.read_at.is_(None))
    query = (unread if unread_only else mine).order_by(Notification.created_at.desc())
    count = db.scalar(select(func.count()).select_from(unread.subquery()))
    return {**paginate(db, query, paging), "unread": count}


@router.post("/notifications/read", status_code=204)
def mark_read(user: CurrentUser, db: Db, notification_id: uuid.UUID | None = None) -> None:
    """Marks one notification as read, or all of them when no id is given."""
    query = update(Notification).where(
        Notification.user_id == user.id, Notification.read_at.is_(None)
    )
    if notification_id:
        query = query.where(Notification.id == notification_id)
    db.execute(query.values(read_at=datetime.now(UTC)))
    db.commit()
