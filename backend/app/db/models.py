import uuid
from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    MetaData,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

ROLES = ("student", "admin")
STEP_STATUSES = ("todo", "doing", "done")


class Base(DeclarativeBase):
    metadata = MetaData(
        naming_convention={
            "ix": "ix_%(column_0_label)s",
            "uq": "uq_%(table_name)s_%(column_0_name)s",
            "ck": "ck_%(table_name)s_%(constraint_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
            "pk": "pk_%(table_name)s",
        }
    )
    type_annotation_map = {datetime: DateTime(timezone=True)}


def uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(primary_key=True, default=uuid.uuid4)


def created() -> Mapped[datetime]:
    return mapped_column(server_default=func.now())


def fk(target: str, *, ondelete: str = "CASCADE", **kwargs) -> Mapped:
    return mapped_column(ForeignKey(target, ondelete=ondelete), **kwargs)


def one_of(column: str, values: tuple[str, ...]) -> CheckConstraint:
    allowed = ", ".join(f"'{v}'" for v in values)
    return CheckConstraint(f"{column} IN ({allowed})", name=column)


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        one_of("role", ROLES),
        one_of("theme", ("system", "light", "dark")),
        CheckConstraint("email = lower(email)", name="email_lowercase"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    email: Mapped[str] = mapped_column(String(254), unique=True)
    full_name: Mapped[str] = mapped_column(String(100))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20), default=ROLES[0])
    is_active: Mapped[bool] = mapped_column(default=True)
    theme: Mapped[str] = mapped_column(String(10), default="system")
    notifications_enabled: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = created()
    last_login_at: Mapped[datetime | None]


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = fk("users.id", index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime]
    revoked_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = created()

    user: Mapped[User] = relationship()


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (Index("ix_notifications_user_created", "user_id", text("created_at DESC")),)

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(String(500))
    link: Mapped[str | None] = mapped_column(String(300))
    read_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = created()


class AuditLog(Base):
    __tablename__ = "audit_logs"
    __table_args__ = (Index("ix_audit_logs_created", text("created_at DESC")),)

    id: Mapped[int] = mapped_column(primary_key=True)
    actor_id: Mapped[uuid.UUID | None] = fk("users.id", ondelete="SET NULL")
    action: Mapped[str] = mapped_column(String(50))
    target: Mapped[str] = mapped_column(String(200))
    detail: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = created()

    actor: Mapped[User | None] = relationship()


class SkillInfo(Base):
    """The parts of the skill catalog that an administrator can change."""

    __tablename__ = "skills"
    __table_args__ = (CheckConstraint("hours BETWEEN 1 AND 500", name="hours"),)

    id: Mapped[str] = mapped_column(String(30), primary_key=True)
    hours: Mapped[int]
    link: Mapped[str] = mapped_column(String(300))
    project: Mapped[str] = mapped_column(String(200))


class Profile(Base):
    __tablename__ = "profiles"
    __table_args__ = (CheckConstraint("hours_per_week BETWEEN 1 AND 60", name="hours_per_week"),)

    user_id: Mapped[uuid.UUID] = fk("users.id", primary_key=True)
    career: Mapped[str | None] = mapped_column(String(30))
    hours_per_week: Mapped[int] = mapped_column(default=10)


class UserSkill(Base):
    __tablename__ = "user_skills"
    __table_args__ = (CheckConstraint("level BETWEEN 1 AND 3", name="level"),)

    user_id: Mapped[uuid.UUID] = fk("users.id", primary_key=True)
    skill_id: Mapped[str] = mapped_column(ForeignKey("skills.id"), primary_key=True)
    level: Mapped[int] = mapped_column(default=2)
    learned_at: Mapped[datetime] = created()


class Plan(Base):
    """A person has one plan. A new one replaces it."""

    __tablename__ = "plans"

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = fk("users.id", unique=True)
    career: Mapped[str] = mapped_column(String(30))
    start_readiness: Mapped[int]
    created_at: Mapped[datetime] = created()

    steps: Mapped[list["PlanStep"]] = relationship(
        order_by="PlanStep.position", passive_deletes=True, cascade="all, delete-orphan"
    )


class PlanStep(Base):
    __tablename__ = "plan_steps"
    __table_args__ = (one_of("status", STEP_STATUSES), UniqueConstraint("plan_id", "skill_id"))

    id: Mapped[uuid.UUID] = uuid_pk()
    plan_id: Mapped[uuid.UUID] = fk("plans.id")
    skill_id: Mapped[str] = mapped_column(ForeignKey("skills.id"))
    position: Mapped[int]
    reason: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(5), default="todo")
    finished_at: Mapped[datetime | None]


class StudyLog(Base):
    __tablename__ = "study_logs"
    __table_args__ = (
        CheckConstraint("minutes BETWEEN 5 AND 720", name="minutes"),
        Index("ix_study_logs_user_day", "user_id", "day"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = fk("users.id")
    skill_id: Mapped[str] = mapped_column(ForeignKey("skills.id"))
    day: Mapped[date]
    minutes: Mapped[int]
    note: Mapped[str] = mapped_column(String(200), default="")


class JobCheck(Base):
    """A saved job description, compared with the skills of the user."""

    __tablename__ = "job_checks"

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = fk("users.id", index=True)
    title: Mapped[str] = mapped_column(String(120))
    text: Mapped[str] = mapped_column(Text)
    skills: Mapped[list] = mapped_column(JSONB)
    created_at: Mapped[datetime] = created()
