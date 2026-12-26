import uuid
from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.orm import joinedload

from app.api.deps import AdminUser, Db, PageParams, paginate, search_pattern
from app.api.schemas import AuditOut, Page, UserOut
from app.core.errors import AppError, NotFound
from app.db.models import ROLES, AuditLog, User
from app.services.audit import add_audit_log
from app.services.auth import end_all_sessions

router = APIRouter(prefix="/admin", tags=["Administration"])
Search = Annotated[str | None, Query(max_length=100)]


class UserAdminIn(BaseModel):
    role: str | None = None
    is_active: bool | None = None


@router.get("/users", response_model=Page[UserOut])
def list_users(_: AdminUser, db: Db, paging: PageParams, q: Search = None, role: str | None = None):
    query = select(User).order_by(User.created_at.desc())
    if q:
        query = query.where(
            or_(User.email.ilike(search_pattern(q)), User.full_name.ilike(search_pattern(q)))
        )
    if role:
        query = query.where(User.role == role)
    return paginate(db, query, paging)


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(user_id: uuid.UUID, body: UserAdminIn, admin: AdminUser, db: Db):
    if user_id == admin.id:
        raise AppError("You cannot change your own role or status.")
    user = db.get(User, user_id)
    if user is None:
        raise NotFound("User not found.")
    if body.role and body.role not in ROLES:
        raise AppError("Unknown role.")
    changes = body.model_dump(exclude_none=True)
    for field, value in changes.items():
        setattr(user, field, value)
    if body.is_active is False:
        end_all_sessions(db, user)
    add_audit_log(db, admin, "user.updated", user.email, **changes)
    db.commit()
    return user


@router.get("/audit", response_model=Page[AuditOut])
def list_audit(_: AdminUser, db: Db, paging: PageParams, q: Search = None):
    query = (
        select(AuditLog)
        .options(joinedload(AuditLog.actor))
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
    )
    if q:
        query = query.where(
            or_(AuditLog.action.ilike(search_pattern(q)), AuditLog.target.ilike(search_pattern(q)))
        )
    return paginate(db, query, paging)
