import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.core.config import get_settings
from app.core.errors import Unauthorized

password_hasher = PasswordHasher()
# When the email does not exist we still verify against this hash, so that an
# attacker cannot find registered emails by measuring the response time.
DUMMY_HASH = password_hasher.hash(secrets.token_hex(16))


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    try:
        password_hasher.verify(password_hash or DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return False
    return password_hash is not None


def create_access_token(user_id: uuid.UUID) -> str:
    settings = get_settings()
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret.get_secret_value(), algorithm="HS256")


def read_access_token(token: str) -> uuid.UUID:
    """Return the user id inside the token, or raise 401 if it is invalid or expired."""
    secret = get_settings().jwt_secret.get_secret_value()
    try:
        payload = jwt.decode(
            token, secret, algorithms=["HS256"], options={"require": ["exp", "sub"]}
        )
        return uuid.UUID(payload["sub"])
    except (jwt.PyJWTError, ValueError) as error:
        raise Unauthorized("Your session has expired. Sign in again.") from error


def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
