import pytest

from app.ml import advisor
from app.ml.catalog import CAREERS, SKILLS
from app.services.planner import add_weeks, build_steps
from app.services.skills_text import ResumeError, find_skills, read_pdf


def test_catalog_is_complete():
    for skill in SKILLS.values():
        assert set(skill.needs) <= set(SKILLS), skill.id
        assert skill.link.startswith("https://") and skill.project
    assert set(advisor.load_models()["skills"]) == set(SKILLS)
    assert set(advisor.load_careers()) == set(CAREERS)


@pytest.mark.parametrize(
    ("skills", "career"),
    [
        ({"html-css", "javascript", "typescript", "react", "vite", "nextjs"}, "frontend"),
        ({"kotlin", "androidstudio", "gradle", "firebase"}, "mobile"),
        ({"docker", "kubernetes", "terraform", "ansible", "aws", "prometheus", "bash"}, "devops"),
        ({"c", "cpp", "assembly", "python"}, "embedded"),
    ],
)
def test_career_match(skills, career):
    match = advisor.match_careers(skills)
    assert sum(match.values()) == pytest.approx(1, abs=1e-3)
    assert career in sorted(match, key=match.get, reverse=True)[:2]


def test_readiness_grows_with_skills():
    assert advisor.readiness("backend", set()) == 0
    some = advisor.readiness("backend", {"sql", "python"})
    more = advisor.readiness("backend", {"sql", "python", "docker", "postgresql"})
    assert 0 < some < more < 100
    core = {s["id"] for s in advisor.core_skills("backend", set())}
    assert advisor.readiness("backend", core) == 100


def test_only_one_skill_of_each_group_is_needed():
    core = advisor.core_skills("frontend", {"vue"})
    ids = [s["id"] for s in core]
    assert "vue" in ids and "react" not in ids and "angular" not in ids


def test_suggestions_fit_to_the_known_skills():
    ids = [s["id"] for s in advisor.suggest_skills("backend", {"java", "sql"}, limit=6)]
    assert "spring" in ids
    assert not {"java", "sql"} & set(ids)
    react = next(
        s
        for s in advisor.suggest_skills("frontend", {"react", "javascript"})
        if s["id"] == "nextjs"
    )
    assert "react" in react["because"]


@pytest.mark.parametrize("career", list(CAREERS))
def test_plan_keeps_the_order_of_prerequisites(career):
    known = {"html-css"}
    steps = build_steps(career, known)
    order = [s["skill"] for s in steps]
    assert 0 < len(order) <= 10 and len(set(order)) == len(order)
    for position, skill in enumerate(order):
        assert set(SKILLS[skill].needs) <= known | set(order[:position])


def test_weeks():
    steps = [
        {"status": "done", "hours": 50, "hours_spent": 50},
        {"status": "doing", "hours": 20, "hours_spent": 5},
        {"status": "todo", "hours": 10, "hours_spent": 0},
    ]
    add_weeks(steps, hours_per_week=10)
    assert [(s["start_week"], s["end_week"]) for s in steps] == [(1, 1), (1, 2), (2, 3)]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Languages: C, C++, Java", {"c", "cpp", "java"}),
        ("I know C++ and C# only", {"cpp", "csharp"}),
        ("JavaScript, React.js and Node.js", {"javascript", "react", "nodejs"}),
        ("We go the extra mile and express ourselves swiftly", set()),
        ("Go services on k8s with PostgreSQL", {"go", "kubernetes", "postgresql"}),
        ("Spring Boot, Hibernate; MySQL.", {"spring", "mysql"}),
        ("Statistics with R, plus Jupyter Notebook", {"r", "jupyter"}),
    ],
)
def test_find_skills(text, expected):
    assert set(find_skills(text)) == expected


def test_broken_pdf():
    with pytest.raises(ResumeError):
        read_pdf(b"%PDF-1.7 broken")
