from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import SkillInfo
from app.ml.catalog import SKILLS


def sync_catalog(db: Session) -> None:
    """Adds skills that are new in the code. Changes made by an administrator are kept."""
    existing = set(db.scalars(select(SkillInfo.id)))
    for skill in SKILLS.values():
        if skill.id not in existing:
            db.add(
                SkillInfo(id=skill.id, hours=skill.hours, link=skill.link, project=skill.project)
            )
    db.commit()
