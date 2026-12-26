"""Tests run against a real PostgreSQL database, created and migrated here."""

import os
from collections.abc import Callable, Iterator

import psycopg
import pytest
from sqlalchemy.engine import make_url

TEST_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/skillpath_test"
)
os.environ["DATABASE_URL"] = TEST_URL
os.environ["JWT_SECRET"] = "test-only-secret-with-more-than-32-characters"
os.environ["ENVIRONMENT"] = "test"
os.environ["REDIS_URL"] = ""
os.environ["LOG_LEVEL"] = "WARNING"
os.environ["LOGIN_RATE_PER_MINUTE"] = "1000"

from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from alembic import command
from app.core.cache import get_cache
from app.db.models import Base, User
from app.db.session import get_sessionmaker
from app.main import app

PASSWORD = "correct-horse-battery"


@pytest.fixture(scope="session", autouse=True)
def database() -> None:
    url = make_url(TEST_URL)
    server = url.set(drivername="postgresql", database="postgres")
    with psycopg.connect(server.render_as_string(hide_password=False), autocommit=True) as conn:
        conn.execute(f'DROP DATABASE IF EXISTS "{url.database}" WITH (FORCE)')
        conn.execute(f'CREATE DATABASE "{url.database}"')
    command.upgrade(Config("alembic.ini"), "head")


@pytest.fixture(autouse=True)
def clean_tables() -> Iterator[None]:
    yield
    get_cache().memory.clear()
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with get_sessionmaker()() as db:
        db.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
        db.commit()


@pytest.fixture
def db() -> Iterator[Session]:
    with get_sessionmaker()() as session:
        yield session


class Account:
    """A signed-in user with the same call style as TestClient."""

    def __init__(self, client: TestClient, email: str) -> None:
        body = client.post(
            "/api/v1/auth/register",
            json={"email": email, "full_name": email.split("@")[0].title() + " User",
                  "password": PASSWORD},
        )  # fmt: skip
        assert body.status_code == 201, body.text
        self.client, self.email = client, email
        self.id = body.json()["user"]["id"]
        self.headers = {"Authorization": f"Bearer {body.json()['access_token']}"}

    def request(self, method: str, path: str, **kwargs):
        return self.client.request(method, f"/api/v1{path}", headers=self.headers, **kwargs)

    def get(self, path: str, **kwargs):
        return self.request("GET", path, **kwargs)

    def post(self, path: str, **kwargs):
        return self.request("POST", path, **kwargs)

    def patch(self, path: str, **kwargs):
        return self.request("PATCH", path, **kwargs)

    def put(self, path: str, **kwargs):
        return self.request("PUT", path, **kwargs)

    def delete(self, path: str, **kwargs):
        return self.request("DELETE", path, **kwargs)


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def make_account(client: TestClient, db: Session) -> Callable[..., Account]:
    def make(email: str = "asha@example.com", role: str | None = None, **fields) -> Account:
        account = Account(client, email)
        if role or fields:
            user = db.get(User, account.id)
            if role:
                user.role = role
            for name, value in fields.items():
                setattr(user, name, value)
            db.commit()
        return account

    return make


@pytest.fixture
def user(make_account) -> Account:
    return make_account()


@pytest.fixture
def admin(make_account) -> Account:
    return make_account("admin@example.com", role="admin")
