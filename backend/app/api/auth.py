from fastapi import APIRouter, Cookie, Request, Response

from app.api.deps import Db
from app.api.schemas import LoginIn, RegisterIn, SessionOut
from app.core.cache import check_rate_limit
from app.core.config import get_settings
from app.core.errors import Unauthorized
from app.services import auth

router = APIRouter(prefix="/auth", tags=["Authentication"])
COOKIE_PATH = "/api/v1/auth"


def send_session(response: Response, session: dict) -> dict:
    """The refresh token goes in a cookie that JavaScript cannot read (HttpOnly) and that
    other websites cannot send (SameSite=Strict). The access token goes in the body."""
    settings = get_settings()
    response.set_cookie(
        "refresh_token",
        session["refresh_token"],
        max_age=settings.refresh_token_days * 24 * 3600,
        path=COOKIE_PATH,
        httponly=True,
        secure=settings.environment == "production",
        samesite="strict",
    )
    return {"access_token": session["access_token"], "user": session["user"]}


def limit_attempts(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    check_rate_limit(f"auth:{ip}", get_settings().login_rate_per_minute, 60)


@router.post("/register", response_model=SessionOut, status_code=201)
def register(body: RegisterIn, request: Request, response: Response, db: Db):
    limit_attempts(request)
    session = auth.register(db, body.email, body.full_name, body.password)
    return send_session(response, session)


@router.post("/login", response_model=SessionOut)
def login(body: LoginIn, request: Request, response: Response, db: Db):
    limit_attempts(request)
    return send_session(response, auth.login(db, body.email, body.password))


@router.post("/refresh", response_model=SessionOut)
def refresh(response: Response, db: Db, refresh_token: str | None = Cookie(default=None)):
    if not refresh_token:
        raise Unauthorized("Sign in to continue.")
    return send_session(response, auth.refresh_session(db, refresh_token))


@router.post("/logout", status_code=204)
def logout(response: Response, db: Db, refresh_token: str | None = Cookie(default=None)) -> None:
    if refresh_token:
        auth.logout(db, refresh_token)
    response.delete_cookie("refresh_token", path=COOKIE_PATH)
