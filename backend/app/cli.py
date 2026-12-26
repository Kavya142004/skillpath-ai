"""Command line tasks: ``python -m app.cli create-admin`` and ``python -m app.cli seed``."""

import argparse
import getpass
import os
import secrets

from sqlalchemy import select

from app.core.security import hash_password
from app.db.models import User
from app.db.session import get_sessionmaker
from app.services.audit import add_audit_log


def create_admin(email: str, name: str) -> None:
    password = os.environ.get("ADMIN_PASSWORD") or getpass.getpass("Password (10+ characters): ")
    if len(password) < 10:
        raise SystemExit("The password must have at least 10 characters.")
    with get_sessionmaker()() as db:
        user = db.scalar(select(User).where(User.email == email.lower()))
        if user is None:
            user = User(email=email.lower(), full_name=name)
            db.add(user)
        user.password_hash = hash_password(password)
        user.role, user.is_active = "admin", True
        db.flush()
        add_audit_log(db, user, "user.admin_created", user.email)
        db.commit()
    print(f"Administrator {email.lower()} is ready.")


def seed() -> None:
    from app.seed import run

    password = os.environ.get("DEMO_PASSWORD") or secrets.token_urlsafe(12)
    with get_sessionmaker()() as db:
        already_seeded = db.scalar(select(User.id).limit(1)) is not None
        accounts = [] if already_seeded else run(db, password)
    print("Demo accounts:", ", ".join(accounts) or "already seeded, nothing changed")
    if accounts:
        print("Password for all of them:", password)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    admin = commands.add_parser("create-admin", help="create or reset an administrator")
    admin.add_argument("--email", required=True)
    admin.add_argument("--name", default="Administrator")
    commands.add_parser("seed", help="load demo data into an empty database")
    args = parser.parse_args()
    if args.command == "create-admin":
        create_admin(args.email, args.name)
    else:
        seed()


if __name__ == "__main__":
    main()
