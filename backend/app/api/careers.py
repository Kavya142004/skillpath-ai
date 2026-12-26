from typing import Annotated

from fastapi import APIRouter, File, Form, UploadFile
from pydantic import BaseModel, Field, HttpUrl, field_validator
from sqlalchemy import delete, select

from app.api.deps import AdminUser, CurrentUser, Db
from app.core.cache import check_rate_limit
from app.core.errors import AppError, NotFound
from app.db.models import Profile, SkillInfo, User, UserSkill
from app.ml import advisor
from app.ml.catalog import CAREERS, SKILLS
from app.services.audit import add_audit_log
from app.services.skills_text import ResumeError, find_skills, read_pdf

router = APIRouter(tags=["Skills and careers"])
MAX_PDF = 5 * 1024 * 1024


class SkillLevel(BaseModel):
    id: str
    level: Annotated[int, Field(ge=1, le=3)] = 2


class ProfileIn(BaseModel):
    career: str | None = None
    hours_per_week: Annotated[int, Field(ge=1, le=60)] = 10
    skills: Annotated[list[SkillLevel], Field(max_length=100)]

    @field_validator("career")
    @classmethod
    def career_exists(cls, value: str | None) -> str | None:
        if value is not None and value not in CAREERS:
            raise ValueError("Unknown career")
        return value

    @field_validator("skills")
    @classmethod
    def skills_exist(cls, value: list[SkillLevel]) -> list[SkillLevel]:
        if any(skill.id not in SKILLS for skill in value):
            raise ValueError("Unknown skill")
        return list({skill.id: skill for skill in value}.values())


class SkillChange(BaseModel):
    hours: Annotated[int, Field(ge=1, le=500)]
    link: HttpUrl
    project: Annotated[str, Field(max_length=200)]


def get_profile(db: Db, user: User) -> Profile:
    profile = db.get(Profile, user.id)
    if profile is None:
        profile = Profile(user_id=user.id, hours_per_week=10)
        db.add(profile)
        db.flush()
    return profile


def known_skills(db: Db, user: User) -> set[str]:
    return set(db.scalars(select(UserSkill.skill_id).where(UserSkill.user_id == user.id)))


def describe_skill(info: SkillInfo) -> dict:
    skill = SKILLS[info.id]
    return {
        "id": skill.id,
        "name": skill.name,
        "area": skill.area,
        "needs": skill.needs,
        "hours": info.hours,
        "link": info.link,
        "project": info.project,
    }


@router.get("/skills")
def list_skills(_: CurrentUser, db: Db):
    # Rows of skills that were removed from the code are ignored.
    rows = db.scalars(select(SkillInfo))
    return sorted(
        (describe_skill(row) for row in rows if row.id in SKILLS), key=lambda s: s["name"].lower()
    )


@router.put("/skills/{skill_id}")
def change_skill(skill_id: str, body: SkillChange, admin: AdminUser, db: Db):
    info = db.get(SkillInfo, skill_id)
    if info is None:
        raise NotFound("Skill not found.")
    info.hours, info.link, info.project = body.hours, str(body.link), body.project
    add_audit_log(db, admin, "skill.changed", skill_id)
    db.commit()
    return describe_skill(info)


@router.get("/profile")
def read_profile(user: CurrentUser, db: Db):
    profile = get_profile(db, user)
    skills = db.scalars(select(UserSkill).where(UserSkill.user_id == user.id)).all()
    db.commit()
    return {
        "career": profile.career,
        "hours_per_week": profile.hours_per_week,
        "skills": [{"id": s.skill_id, "level": s.level} for s in skills],
    }


@router.put("/profile")
def save_profile(body: ProfileIn, user: CurrentUser, db: Db):
    profile = get_profile(db, user)
    profile.career, profile.hours_per_week = body.career, body.hours_per_week
    levels = {skill.id: skill.level for skill in body.skills}
    # Keep the rows of skills that stay, so the date when they were learned is not lost.
    db.execute(
        delete(UserSkill).where(UserSkill.user_id == user.id, UserSkill.skill_id.not_in(levels))
    )
    current = {
        s.skill_id: s for s in db.scalars(select(UserSkill).where(UserSkill.user_id == user.id))
    }
    for skill, level in levels.items():
        if skill in current:
            current[skill].level = level
        else:
            db.add(UserSkill(user_id=user.id, skill_id=skill, level=level))
    db.commit()
    return read_profile(user, db)


def read_resume(user: User, text: str, file: UploadFile | None) -> str:
    """The text of the resume, from the form or from a PDF. It is never saved."""
    check_rate_limit(f"extract:{user.id}", 30, 3600)
    if file is None:
        return text
    data = file.file.read(MAX_PDF + 1)
    if len(data) > MAX_PDF:
        raise AppError("The PDF must be smaller than 5 MB.")
    if not data.startswith(b"%PDF"):
        raise AppError("Upload a PDF file.")
    try:
        return read_pdf(data)
    except ResumeError as error:
        raise AppError(str(error)) from error


@router.post("/profile/extract")
def extract_skills(
    user: CurrentUser,
    text: Annotated[str, Form(max_length=50_000)] = "",
    file: Annotated[UploadFile | None, File()] = None,
):
    """Finds skills in a resume. The resume itself is not saved."""
    return {"skills": find_skills(read_resume(user, text, file))}


@router.get("/careers")
def list_careers(user: CurrentUser, db: Db):
    """All careers with the match for my skills, best first."""
    known = known_skills(db, user)
    match = advisor.match_careers(known) if len(known) >= 3 else {}
    careers = [
        {
            "id": key,
            "name": career["name"],
            "about": career["about"],
            "match": round(match[key], 4) if match else None,
            "readiness": advisor.readiness(key, known),
            "top_skills": [s["id"] for s in advisor.core_skills(key, set())[:5]],
        }
        for key, career in CAREERS.items()
    ]
    return sorted(careers, key=lambda c: (-(c["match"] or 0), -c["readiness"], c["name"]))


@router.get("/careers/{career}")
def read_career(career: str, user: CurrentUser, db: Db):
    if career not in CAREERS:
        raise NotFound("Career not found.")
    known = known_skills(db, user)
    facts = advisor.load_careers()[career]
    return {
        "id": career,
        "name": CAREERS[career]["name"],
        "about": CAREERS[career]["about"],
        "people": facts["people"],
        "readiness": advisor.readiness(career, known),
        "core_skills": advisor.core_skills(career, known),
        "suggestions": advisor.suggest_skills(career, known, limit=6),
        "salaries": facts["salaries"][:8],
        "india": next((s for s in facts["salaries"] if s["country"] == "India"), None),
    }


@router.get("/model-card")
def model_card(_: CurrentUser):
    return {**advisor.load_model_card(), "matching": advisor.load_matching_test()}
