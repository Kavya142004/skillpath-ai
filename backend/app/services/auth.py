import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError, Conflict, Unauthorized
from app.core.security import (
    create_access_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)
from app.db.models import RefreshToken, User
from app.services.audit import add_audit_log

OLD_TOKEN_TIME = timedelta(seconds=30)


def create_session(db: Session, user: User) -> dict:
    """Create a short-lived access token and a long-lived refresh token.

    Only the hash of the refresh token is saved, so a leaked database does not
    give anyone a working session.
    """
    refresh_token = secrets.token_urlsafe(48)
    days = get_settings().refresh_token_days
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_refresh_token(refresh_token),
            expires_at=datetime.now(UTC) + timedelta(days=days),
        )
    )
    return {
        "user": user,
        "access_token": create_access_token(user.id),
        "refresh_token": refresh_token,
    }


def register(db: Session, email: str, full_name: str, password: str) -> dict:
    user = User(email=email, full_name=full_name, password_hash=hash_password(password))
    user.last_login_at = datetime.now(UTC)
    db.add(user)
    try:
        db.flush()
    except IntegrityError as error:
        # The unique constraint on email decides, even if two requests come together.
        db.rollback()
        raise Conflict("An account with this email already exists.") from error
    session = create_session(db, user)
    add_audit_log(db, user, "user.registered", user.email)
    db.commit()
    return session


def login(db: Session, email: str, password: str) -> dict:
    user = db.scalar(select(User).where(User.email == email))
    if not verify_password(password, user.password_hash if user else None):
        raise Unauthorized("Email or password is incorrect.")
    if not user.is_active:
        raise Unauthorized("This account is not active. Contact an administrator.")
    user.last_login_at = datetime.now(UTC)
    session = create_session(db, user)
    db.commit()
    return session


def refresh_session(db: Session, refresh_token: str) -> dict:
    """Exchange a refresh token for a new session.

    The old token ends after a few seconds and not at once. If the page is reloaded before the
    answer arrives, the browser still has the old cookie and the user must not be signed out.
    """
    now = datetime.now(UTC)
    token = db.scalar(
        select(RefreshToken)
        .where(RefreshToken.token_hash == hash_refresh_token(refresh_token))
        .with_for_update()
    )
    if token is None or token.revoked_at or token.expires_at < now or not token.user.is_active:
        raise Unauthorized("Your session has expired. Sign in again.")
    token.expires_at = min(token.expires_at, now + OLD_TOKEN_TIME)
    session = create_session(db, token.user)
    db.commit()
    return session


def logout(db: Session, refresh_token: str) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.token_hash == hash_refresh_token(refresh_token))
        .values(revoked_at=datetime.now(UTC))
    )
    db.commit()


def end_all_sessions(db: Session, user: User) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )


def change_password(db: Session, user: User, current: str, new: str) -> dict:
    if not verify_password(current, user.password_hash):
        raise AppError("The current password is incorrect.")
    user.password_hash = hash_password(new)
    end_all_sessions(db, user)
    session = create_session(db, user)
    add_audit_log(db, user, "user.password_changed", user.email)
    db.commit()
    return session
