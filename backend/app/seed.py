"""Demo data: a student in the middle of a learning plan."""

from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.models import JobCheck, Plan, PlanStep, Profile, StudyLog, User, UserSkill
from app.ml.advisor import readiness
from app.services.catalog import sync_catalog
from app.services.planner import build_steps
from app.services.skills_text import find_skills

SKILLS = {"html-css": 2, "java": 2, "sql": 2, "c": 1, "javascript": 1, "mysql": 2}
JOB = """Junior back-end developer
We are a small team in Pune and make software for hospitals.
- You build REST APIs with Java and Spring Boot
- You know SQL and PostgreSQL and can make slow queries faster
- You have worked with Docker
- You write tests for your code
- You explain technical topics to doctors and nurses
- Nice to have: AWS, Redis, Kubernetes and some React"""


def run(db: Session, password: str) -> list[str]:
    sync_catalog(db)
    password_hash = hash_password(password)
    student = User(email="student@example.com", full_name="Kiran Student", role="student")
    admin = User(email="admin@example.com", full_name="Ravi Admin", role="admin")
    for user in (student, admin):
        user.password_hash = password_hash
        db.add(user)
    db.flush()

    now = datetime.now(UTC)
    start = now - timedelta(days=38)
    db.add(Profile(user_id=student.id, career="backend", hours_per_week=12))
    for skill, level in SKILLS.items():
        db.add(UserSkill(user_id=student.id, skill_id=skill, level=level, learned_at=start))

    known = set(SKILLS)
    plan = Plan(
        user_id=student.id,
        career="backend",
        start_readiness=readiness("backend", known),
        created_at=start,
    )
    steps = build_steps("backend", known)
    plan.steps = [
        PlanStep(skill_id=s["skill"], reason=s["reason"], position=i, status="todo")
        for i, s in enumerate(steps)
    ]
    db.add(plan)
    first, second, third = plan.steps[:3]
    for step, days_ago in ((first, 24), (second, 9)):
        step.status, step.finished_at = "done", now - timedelta(days=days_ago)
        db.add(
            UserSkill(
                user_id=student.id, skill_id=step.skill_id, level=1, learned_at=step.finished_at
            )
        )
    third.status = "doing"

    for days_ago in range(37, 0, -1):
        if days_ago % 7 in (2, 5) and days_ago > 5:  # some days off
            continue
        step = first if days_ago >= 24 else second if days_ago >= 9 else third
        minutes = 60 + (days_ago * 37) % 75
        day = (now - timedelta(days=days_ago)).date()
        db.add(StudyLog(user_id=student.id, skill_id=step.skill_id, day=day, minutes=minutes))
    db.add(
        JobCheck(
            user_id=student.id, title="Junior back-end developer", text=JOB, skills=find_skills(JOB)
        )
    )
    db.commit()
    return [student.email, admin.email]
