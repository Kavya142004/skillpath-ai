import io
from datetime import UTC, date, datetime, timedelta

import pytest

from app.api.learning import count_streak
from app.db.models import UserSkill
from app.services.job_match import split_lines

SKILLS = [{"id": "java", "level": 2}, {"id": "sql", "level": 2}, {"id": "html-css", "level": 1}]


def make_pdf(text: str) -> bytes:
    """Smallest possible PDF with one line of text."""
    stream = f"BT /F1 12 Tf 50 700 Td ({text}) Tj ET".encode()
    parts = [
        b"<</Type/Catalog/Pages 2 0 R>>",
        b"<</Type/Pages/Kids[3 0 R]/Count 1>>",
        b"<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents 4 0 R"
        b"/Resources<</Font<</F1 5 0 R>>>>>>",
        b"<</Length %d>>stream\n%s\nendstream" % (len(stream), stream),
        b"<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
    ]
    output = io.BytesIO(b"%PDF-1.4\n")
    output.seek(0, 2)
    places = []
    for number, part in enumerate(parts, 1):
        places.append(output.tell())
        output.write(b"%d 0 obj%sendobj\n" % (number, part))
    start = output.tell()
    output.write(b"xref\n0 6\n0000000000 65535 f \n")
    output.writelines(b"%010d 00000 n \n" % place for place in places)
    output.write(b"trailer<</Size 6/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF" % start)
    return output.getvalue()


@pytest.fixture
def student(user):
    body = {"career": "backend", "hours_per_week": 10, "skills": SKILLS}
    assert user.put("/profile", json=body).status_code == 200
    return user


def test_profile(user, db):
    empty = user.get("/profile").json()
    assert empty["skills"] == [] and empty["career"] is None
    user.put("/profile", json={"skills": SKILLS})
    first = db.get(UserSkill, (user.id, "java")).learned_at
    db.commit()
    changed = user.put("/profile", json={"career": "qa", "skills": [{"id": "java", "level": 3}]})
    assert changed.json()["skills"] == [{"id": "java", "level": 3}]
    db.expire_all()
    assert db.get(UserSkill, (user.id, "java")).learned_at == first
    assert user.put("/profile", json={"skills": [{"id": "cooking"}]}).status_code == 422
    assert user.put("/profile", json={"career": "king", "skills": []}).status_code == 422


def test_extract_from_pdf_and_text(user):
    pdf = make_pdf("Skills: Python, Django, PostgreSQL and Docker")
    found = user.post("/profile/extract", files={"file": ("cv.pdf", pdf)}).json()["skills"]
    assert set(found) == {"python", "django", "postgresql", "docker"}
    assert user.post("/profile/extract", data={"text": "TypeScript"}).json()["skills"] == [
        "typescript"
    ]
    wrong = user.post("/profile/extract", files={"file": ("cv.pdf", b"hello")})
    assert wrong.status_code == 400


def test_careers(student, make_account):
    careers = student.get("/careers").json()
    assert len(careers) == 14 and careers[0]["match"] >= careers[1]["match"]
    detail = student.get("/careers/backend").json()
    assert len(detail["core_skills"]) == 12
    assert detail["suggestions"] and detail["salaries"]
    assert student.get("/careers/king").status_code == 404
    # with fewer than three skills there is nothing to compare
    new = make_account("new@example.com")
    assert all(c["match"] is None for c in new.get("/careers").json())


def test_plan(user, make_account):
    assert user.get("/plan").json() is None
    assert user.post("/plan").status_code == 400  # no career yet
    user.put("/profile", json={"career": "backend", "skills": SKILLS})
    plan = user.post("/plan").json()
    assert plan["steps"] and plan["readiness"] == plan["start_readiness"]
    step = plan["steps"][0]
    path = f"/plan/steps/{step['id']}"
    done = user.patch(path, json={"status": "done"}).json()
    assert done["readiness"] >= plan["readiness"]
    assert step["skill"] in {s["id"] for s in user.get("/profile").json()["skills"]}
    undone = user.patch(path, json={"status": "todo"}).json()
    assert undone["readiness"] == plan["readiness"]
    other = make_account("other@example.com")
    assert other.patch(path, json={"status": "done"}).status_code == 404


def test_finishing_the_plan_sends_a_notification(student):
    plan = student.post("/plan").json()
    for step in plan["steps"]:
        plan = student.patch(f"/plan/steps/{step['id']}", json={"status": "done"}).json()
    assert plan["weeks_left"] == 0
    assert student.get("/notifications").json()["items"][0]["title"] == "Plan finished"


def test_study_time(student):
    skill = student.post("/plan").json()["steps"][0]["skill"]
    today = datetime.now(UTC).date()
    body = {"skill_id": skill, "day": today.isoformat(), "minutes": 90}
    assert student.post("/study-logs", json=body).status_code == 201
    dashboard = student.get("/dashboard").json()
    assert dashboard["streak"] == 1 and dashboard["weeks"][-1]["hours"] == 1.5
    step = dashboard["plan"]["steps"][0]
    assert step["status"] == "doing" and step["hours_spent"] == 1.5
    late = body | {"day": (today + timedelta(days=5)).isoformat()}
    assert student.post("/study-logs", json=late).status_code == 400
    student.post("/study-logs", json=body | {"minutes": 720})
    assert student.post("/study-logs", json=body | {"minutes": 720}).status_code == 400


def test_streak():
    today = date(2026, 1, 10)
    days = {today - timedelta(days=i) for i in (1, 2, 3, 5)}
    assert count_streak(days, today) == 3
    assert count_streak(days | {today}, today) == 4
    assert count_streak(set(), today) == 0


def test_job_check(student, make_account):
    text = "We need Java, Spring Boot, PostgreSQL and Docker for our new banking platform."
    job = student.post("/jobs", json={"title": "Java developer", "text": text}).json()
    assert {s["id"] for s in job["skills"]} == {"java", "spring", "postgresql", "docker"}
    assert job["match"] == 25
    student.put("/profile", json={"skills": [*SKILLS, {"id": "mysql", "level": 2}]})
    again = student.get("/jobs").json()[0]
    assert again["match"] == 38  # MySQL counts half for PostgreSQL
    assert student.post("/jobs", json={"title": "Cook", "text": "Cooking " * 10}).status_code == 400
    other = make_account("other@example.com")
    assert other.get("/jobs").json() == []
    assert other.delete(f"/jobs/{job['id']}").status_code == 404
    assert student.delete(f"/jobs/{job['id']}").status_code == 204


def test_admin_changes_a_skill(user, admin):
    body = {"hours": 99, "link": "https://example.com/java", "project": "Something new"}
    assert user.put("/skills/java", json=body).status_code == 403
    assert admin.put("/skills/java", json=body).json()["hours"] == 99
    assert admin.put("/skills/java", json=body | {"link": "javascript:alert(1)"}).status_code == 422
    skills = {s["id"]: s for s in user.get("/skills").json()}
    assert len(skills) == 74 and skills["java"]["hours"] == 99


def test_model_card(user):
    card = user.get("/model-card").json()
    assert (
        card["suggestions"]["personal"]["hit_5"] > card["suggestions"]["popular_in_career"]["hit_5"]
    )


RESUME = """Summary
- Worked with four other students on our final project
- Built a REST API with Java and Spring Boot for a library
- Designed posters for the college festival"""


def test_compare_job_with_resume(student, make_account):
    text = "We are a young company.\n- You can work well in a team\n- Experience with Java\n- Knowledge of Kubernetes"
    job = student.post("/jobs", json={"title": "Java developer", "text": text}).json()
    lines = student.post(f"/jobs/{job['id']}/compare", data={"text": RESUME}).json()["lines"]
    team, java, kubernetes = lines  # the sentence about the company asks for nothing
    assert team["line"] == "Worked with four other students on our final project"
    assert java["fit"] == "good" and java["missing"] == []
    assert kubernetes["fit"] != "good" and kubernetes["missing"] == ["kubernetes"]
    assert student.post(f"/jobs/{job['id']}/compare", data={"text": "hi"}).status_code == 400
    wrong = {"file": ("resume.pdf", b"no pdf", "application/pdf")}
    assert student.post(f"/jobs/{job['id']}/compare", files=wrong).status_code == 400
    other = make_account("other@example.com")
    assert other.post(f"/jobs/{job['id']}/compare", data={"text": RESUME}).status_code == 404


def test_lines_of_a_pdf_are_joined():
    text = "• Built a web application that shows\nthe bus times of the city\n• Won a prize. Taught C to children"
    assert split_lines(text) == [
        "Built a web application that shows the bus times of the city",
        "Won a prize.",
        "Taught C to children",
    ]


def test_calendar_file(student):
    assert student.get("/plan/calendar.ics").status_code == 404
    student.put("/profile", json={"career": "backend", "skills": [{"id": "sql"}]})
    plan = student.post("/plan").json()
    student.patch(f"/plan/steps/{plan['steps'][0]['id']}", json={"status": "done"})
    response = student.get("/plan/calendar.ics")
    assert response.headers["content-type"].startswith("text/calendar")
    lines = response.text.split("\r\n")
    assert lines[0] == "BEGIN:VCALENDAR" and lines[-2:] == ["END:VCALENDAR", ""]
    assert lines.count("BEGIN:VEVENT") == len(plan["steps"]) - 1
    assert all(len(line.encode()) <= 75 for line in lines)
    assert f"SUMMARY:Learn {plan['steps'][1]['name']}" in lines
