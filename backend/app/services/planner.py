"""Builds a learning plan: which skills, in which order, and in which week."""

from datetime import UTC, date, datetime, timedelta

from app.ml.advisor import core_skills, skill_scores
from app.ml.catalog import SKILLS

MAX_STEPS = 10


def add_prerequisites(skill: str, known: set[str], result: list[str]) -> None:
    """Depth-first search: what a skill needs comes before the skill itself."""
    if skill in known or skill in result:
        return
    for needed in SKILLS[skill].needs:
        add_prerequisites(needed, known, result)
    result.append(skill)


def build_steps(career: str, known: set[str]) -> list[dict]:
    missing = [s for s in core_skills(career, known) if not s["known"]]
    likely = skill_scores(career, known)
    # Mix how much the career needs a skill with how well it fits to what is known already.
    missing.sort(key=lambda s: -(s["weight"] + likely[s["id"]]))

    order: list[str] = []
    for skill in missing:
        before = len(order)
        add_prerequisites(skill["id"], known, order)
        if len(order) > MAX_STEPS:
            del order[before:]  # do not add half of a chain
            break
    wanted = {s["id"]: s for s in missing}
    steps = []
    for skill in order:
        if skill in wanted:
            share, demand = (
                round(wanted[skill]["weight"] * 100),
                round(wanted[skill]["demand"] * 100),
            )
            reason = f"{share}% of the people in this career use it"
            if share != demand:
                reason += " or something similar"
        else:
            needed_by = next(s for s in order if skill in SKILLS[s].needs)
            reason = f"You need it for {SKILLS[needed_by].name}"
        steps.append({"skill": skill, "reason": reason})
    return steps


def write_calendar(steps: list[dict], start: date) -> str:
    """The open steps as an iCalendar file, which every phone and Google Calendar can import."""

    def clean(text: str) -> str:
        for sign in "\\;,":
            text = text.replace(sign, "\\" + sign)
        return text

    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SkillPath AI//Plan//EN"]
    for step in steps:
        if step["status"] == "done":
            continue
        first = start + timedelta(weeks=step["start_week"] - 1)
        end = start + timedelta(weeks=step["end_week"])  # the day after the last one
        lines += [
            "BEGIN:VEVENT",
            f"UID:{step['id']}@skillpath",
            f"DTSTAMP:{datetime.now(UTC):%Y%m%dT%H%M%SZ}",
            f"DTSTART;VALUE=DATE:{first:%Y%m%d}",
            f"DTEND;VALUE=DATE:{end:%Y%m%d}",
            clean(f"SUMMARY:Learn {step['name']}"),
            clean(f"DESCRIPTION:{step['project']} ({step['hours']} hours)"),
            f"URL:{step['link']}",
            "END:VEVENT",
        ]
    # The standard allows 75 bytes in a line, longer ones continue after a space
    parts = []
    for line in [*lines, "END:VCALENDAR"]:
        while len(line.encode()) > 75:
            cut = 74
            while len(line[:cut].encode()) > 74:
                cut -= 1
            parts.append(line[:cut])
            line = " " + line[cut:]
        parts.append(line)
    return "\r\n".join(parts) + "\r\n"


def add_weeks(steps: list[dict], hours_per_week: int) -> list[dict]:
    """Adds start and end week. Finished steps take no more time."""
    used = 0.0
    for step in steps:
        hours = 0 if step["status"] == "done" else max(step["hours"] - step["hours_spent"], 1)
        step["start_week"] = int(used // hours_per_week) + 1
        used += hours
        step["end_week"] = max(int((used - 0.01) // hours_per_week) + 1, step["start_week"])
    return steps
