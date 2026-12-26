import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, Response, UploadFile
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import delete, func, select

from app.api.careers import get_profile, known_skills, read_resume
from app.api.deps import CurrentUser, Db
from app.core.errors import AppError, Conflict, NotFound
from app.db.models import JobCheck, Plan, PlanStep, SkillInfo, StudyLog, User, UserSkill
from app.ml import advisor
from app.ml.catalog import CAREERS, SKILLS
from app.services.job_match import compare
from app.services.notifications import notify
from app.services.planner import add_weeks, build_steps, write_calendar
from app.services.skills_text import find_skills

router = APIRouter(tags=["Learning"])


class StepChange(BaseModel):
    status: Literal["todo", "doing", "done"]


class StudyIn(BaseModel):
    skill_id: str
    day: date
    minutes: Annotated[int, Field(ge=5, le=720)]
    note: Annotated[str, Field(max_length=200)] = ""


class JobIn(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    text: Annotated[str, Field(min_length=50, max_length=20_000)]


def find_plan(db: Db, user: User) -> Plan | None:
    return db.scalar(select(Plan).where(Plan.user_id == user.id))


def describe_plan(db: Db, user: User, plan: Plan) -> dict:
    infos = {info.id: info for info in db.scalars(select(SkillInfo))}
    minutes = dict(
        db.execute(
            select(StudyLog.skill_id, func.sum(StudyLog.minutes))
            .where(StudyLog.user_id == user.id, StudyLog.day >= plan.created_at.date())
            .group_by(StudyLog.skill_id)
        ).all()
    )
    hours_per_week = get_profile(db, user).hours_per_week
    steps = [
        {
            "id": step.id,
            "skill": step.skill_id,
            "name": SKILLS[step.skill_id].name,
            "status": step.status,
            "reason": step.reason,
            "hours": infos[step.skill_id].hours,
            "hours_spent": round(minutes.get(step.skill_id, 0) / 60, 1),
            "link": infos[step.skill_id].link,
            "project": infos[step.skill_id].project,
            "finished_at": step.finished_at,
        }
        for step in plan.steps
    ]
    add_weeks(steps, hours_per_week)
    open_weeks = [step["end_week"] for step in steps if step["status"] != "done"]
    return {
        "career": plan.career,
        "career_name": CAREERS[plan.career]["name"],
        "created_at": plan.created_at,
        "hours_per_week": hours_per_week,
        "start_readiness": plan.start_readiness,
        "readiness": advisor.readiness(plan.career, known_skills(db, user)),
        "weeks_left": max(open_weeks, default=0),
        "steps": steps,
    }


@router.get("/plan")
def read_plan(user: CurrentUser, db: Db):
    plan = find_plan(db, user)
    return describe_plan(db, user, plan) if plan else None


@router.get("/plan/calendar.ics")
def export_calendar(user: CurrentUser, db: Db):
    """The open steps of the plan for the calendar of a phone, starting this week."""
    plan = find_plan(db, user)
    if plan is None:
        raise NotFound("There is no plan yet.")
    today = datetime.now(UTC).date()
    monday = today - timedelta(days=today.weekday())
    text = write_calendar(describe_plan(db, user, plan)["steps"], monday)
    return Response(text, media_type="text/calendar")


@router.post("/plan", status_code=201)
def create_plan(user: CurrentUser, db: Db):
    """Makes a plan for the career in my profile. It replaces the old plan."""
    profile = get_profile(db, user)
    if profile.career is None:
        raise AppError("Choose a career goal first.")
    known = known_skills(db, user)
    steps = build_steps(profile.career, known)
    if not steps:
        raise Conflict("You already know the core skills of this career.")
    db.execute(delete(Plan).where(Plan.user_id == user.id))
    plan = Plan(
        user_id=user.id,
        career=profile.career,
        start_readiness=advisor.readiness(profile.career, known),
    )
    plan.steps = [
        PlanStep(skill_id=step["skill"], reason=step["reason"], position=i, status="todo")
        for i, step in enumerate(steps)
    ]
    db.add(plan)
    db.commit()
    return describe_plan(db, user, plan)


@router.patch("/plan/steps/{step_id}")
def change_step(step_id: uuid.UUID, body: StepChange, user: CurrentUser, db: Db):
    step = db.get(PlanStep, step_id)
    plan = find_plan(db, user)
    if step is None or plan is None or step.plan_id != plan.id:
        raise NotFound("Step not found.")
    learned = db.get(UserSkill, (user.id, step.skill_id))
    if body.status == "done" and step.status != "done":
        step.finished_at = datetime.now(UTC)
        if learned is None:
            db.add(UserSkill(user_id=user.id, skill_id=step.skill_id, level=1))
    elif body.status != "done" and step.status == "done":
        step.finished_at = None
        if learned is not None:
            db.delete(learned)
    step.status = body.status
    db.flush()
    if all(s.status == "done" for s in plan.steps):
        notify(db, user, "Plan finished", f"You learned everything for {plan.career}.", "/app/plan")
    db.commit()
    return describe_plan(db, user, plan)


@router.post("/study-logs", status_code=201)
def add_study_time(body: StudyIn, user: CurrentUser, db: Db):
    if body.skill_id not in SKILLS:
        raise NotFound("Skill not found.")
    today = datetime.now(UTC).date()
    # One day of tolerance, because the user can be in a time zone ahead of UTC.
    if body.day > today + timedelta(days=1):
        raise AppError("The day is in the future.")
    already = db.scalar(
        select(func.coalesce(func.sum(StudyLog.minutes), 0)).where(
            StudyLog.user_id == user.id, StudyLog.day == body.day
        )
    )
    if already + body.minutes > 24 * 60:
        raise AppError("That is more than 24 hours on one day.")
    db.add(StudyLog(user_id=user.id, **body.model_dump()))
    plan = find_plan(db, user)
    for step in plan.steps if plan else []:
        if step.skill_id == body.skill_id and step.status == "todo":
            step.status = "doing"
    db.commit()
    return {"minutes_on_this_day": already + body.minutes}


def count_streak(days: set[date], today: date) -> int:
    """Days in a row with study time. Today may still be missing."""
    day = today if today in days else today - timedelta(days=1)
    streak = 0
    while day in days:
        streak += 1
        day -= timedelta(days=1)
    return streak


@router.get("/dashboard")
def dashboard(user: CurrentUser, db: Db):
    today = datetime.now(UTC).date()
    rows = db.execute(
        select(StudyLog.day, func.sum(StudyLog.minutes))
        .where(StudyLog.user_id == user.id)
        .group_by(StudyLog.day)
    )
    minutes = {day: int(total) for day, total in rows}
    monday = today - timedelta(days=today.weekday())
    weeks = [monday - timedelta(weeks=i) for i in range(7, -1, -1)]
    known = known_skills(db, user)
    profile = get_profile(db, user)
    plan = find_plan(db, user)
    db.commit()
    return {
        "career": profile.career,
        "career_name": CAREERS[profile.career]["name"] if profile.career else None,
        "readiness": advisor.readiness(profile.career, known) if profile.career else None,
        "known_skills": len(known),
        "hours_per_week": profile.hours_per_week,
        "streak": count_streak(set(minutes), today),
        "weeks": [
            {
                "start": week,
                "hours": round(
                    sum(minutes.get(week + timedelta(days=d), 0) for d in range(7)) / 60, 1
                ),
            }
            for week in weeks
        ],
        "plan": describe_plan(db, user, plan) if plan else None,
    }


def describe_job(job: JobCheck, known: set[str]) -> dict:
    # Alternatives count: a job that asks for MySQL is fine if you know PostgreSQL.
    groups = {SKILLS[s].group: s for s in known if s in SKILLS and SKILLS[s].group}
    skills = []
    for skill in job.skills:
        similar = groups.get(SKILLS[skill].group) if skill not in known else None
        skills.append({"id": skill, "known": skill in known, "similar": similar})
    points = sum(1 if s["known"] else 0.5 if s["similar"] else 0 for s in skills)
    return {
        "id": job.id,
        "title": job.title,
        "created_at": job.created_at,
        "skills": skills,
        "match": round(100 * points / len(skills)) if skills else None,
    }


@router.get("/jobs")
def list_jobs(user: CurrentUser, db: Db):
    known = known_skills(db, user)
    jobs = db.scalars(
        select(JobCheck)
        .where(JobCheck.user_id == user.id)
        .order_by(JobCheck.created_at.desc())
        .limit(50)
    )
    return [describe_job(job, known) for job in jobs]


@router.post("/jobs", status_code=201)
def check_job(body: JobIn, user: CurrentUser, db: Db):
    skills = find_skills(body.text)
    if not skills:
        raise AppError("No known skill was found in this text.")
    job = JobCheck(user_id=user.id, title=body.title, text=body.text, skills=skills)
    db.add(job)
    db.commit()
    return describe_job(job, known_skills(db, user))


def get_job(db: Db, user: User, job_id: uuid.UUID) -> JobCheck:
    job = db.get(JobCheck, job_id)
    if job is None or job.user_id != user.id:
        raise NotFound("Job not found.")
    return job


@router.post("/jobs/{job_id}/compare")
def compare_with_resume(
    job_id: uuid.UUID,
    user: CurrentUser,
    db: Db,
    text: Annotated[str, Form(max_length=50_000)] = "",
    file: Annotated[UploadFile | None, File()] = None,
):
    """Which line of my resume fits to each requirement? The resume is read once and not saved."""
    job = get_job(db, user, job_id)
    lines = compare(job.text, read_resume(user, text, file))
    if not lines:
        raise AppError("Nothing to compare. The job or the resume has no full sentences.")
    return {"lines": lines}


@router.delete("/jobs/{job_id}", status_code=204)
def delete_job(job_id: uuid.UUID, user: CurrentUser, db: Db) -> None:
    db.delete(get_job(db, user, job_id))
    db.commit()
