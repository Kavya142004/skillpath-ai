"""Compares a resume with a job, line by line and by meaning.

"You can work well in a team" and "Worked with four other students" have no word in common. The sentence network
gives both a similar direction, so the application can say which line of the resume fits best to a requirement.
"""

import re

from app.ml.catalog import SKILLS
from app.ml.sentences import embed
from app.services.skills_text import find_skills

MAX_LINES = 120
GOOD, WEAK = 0.39, 0.25  # GOOD comes from ml/test_matching.py
# Words of lines that ask for something, so "We are a young company" is left out
ASKS = re.compile(
    r"experien|knowledge|skill|abilit|able to|familiar|understand|degree|bachelor|master|proficien|fluent|strong|"
    r"you (?:will|can|have|know|write|build|work|like|are)|must|nice to have|responsib|"
    r"\b(?:build|design|develop|write|test|maintain|improve|analy[sz]e|lead|create|deploy|monitor)\b",
    re.IGNORECASE,
)


def split_lines(text: str) -> list[str]:
    """Bullet points and sentences. Lines that a PDF cut in the middle are joined again."""
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"(?<=,)\n|(?<=[a-z])\n(?=[a-z(])", " ", text)
    parts = re.split(r"\n+|[•●▪◦‣·;]|(?<=[a-z)\d]{2}[.!?]) +(?=[A-Z])", text)
    lines = [part.strip(" -–*\t\r") for part in parts]
    return [line[:300] for line in lines if len(line) >= 12][:MAX_LINES]


def compare(job: str, resume: str) -> list[dict]:
    """For each requirement the best line of the resume."""
    requirements = [line for line in split_lines(job) if ASKS.search(line) or find_skills(line)]
    lines = split_lines(resume)
    if not requirements or not lines:
        return []
    similarity = embed(requirements) @ embed(lines).T
    found = find_skills(resume)
    # Who writes MySQL also knows SQL
    known = set(found).union(*(SKILLS[skill].needs for skill in found))
    result = []
    for requirement, row in zip(requirements, similarity, strict=True):
        best = int(row.argmax())
        asked = find_skills(requirement)
        missing = [skill for skill in asked if skill not in known]
        if asked and not missing:
            fit = "good"  # all named skills are in the resume, that is stronger than the meaning
        elif row[best] >= GOOD and not missing:
            fit = "good"
        else:
            fit = "maybe" if row[best] >= WEAK or len(missing) < len(asked) else "none"
        result.append(
            {
                "requirement": requirement,
                "line": lines[best] if row[best] >= WEAK else None,
                "fit": fit,
                "missing": missing,
            }
        )
    return result
