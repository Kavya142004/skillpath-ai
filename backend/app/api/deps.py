from typing import Annotated

from fastapi import Depends, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.core.errors import Forbidden, Unauthorized
from app.core.security import read_access_token
from app.db.models import User
from app.db.session import get_db

Db = Annotated[Session, Depends(get_db)]
bearer = HTTPBearer(auto_error=False)


def get_current_user(
    db: Db, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]
) -> User:
    if credentials is None:
        raise Unauthorized("Sign in to continue.")
    user = db.get(User, read_access_token(credentials.credentials))
    if user is None or not user.is_active:
        raise Unauthorized("This account is not active.")
    return user


def require_role(*roles: str):
    """Use as a dependency: Depends(require_role("admin"))"""

    def check_role(user: Annotated[User, Depends(get_current_user)]) -> User:
        if user.role not in roles:
            raise Forbidden("Your role does not allow this action.")
        return user

    return check_role


CurrentUser = Annotated[User, Depends(get_current_user)]
AdminUser = Annotated[User, Depends(require_role("admin"))]


class Paging:
    def __init__(
        self,
        page: Annotated[int, Query(ge=1, le=10000)] = 1,
        page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    ):
        self.page = page
        self.page_size = page_size


PageParams = Annotated[Paging, Depends()]


def paginate(db: Session, query: Select, paging: Paging) -> dict:
    total = db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    offset = (paging.page - 1) * paging.page_size
    items = db.scalars(query.offset(offset).limit(paging.page_size)).all()
    return {"items": items, "total": total, "page": paging.page, "page_size": paging.page_size}


def search_pattern(text: str) -> str:
    """Escape % and _ so they are searched as normal characters."""
    text = text.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{text}%"
