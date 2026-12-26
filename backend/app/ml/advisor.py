"""Uses the trained models: which careers fit, and which skill to learn next.

Both models are logistic regressions stored as numbers. A prediction is a multiplication
of skills and weights, so every suggestion can be explained with the weights.
"""

import json
from functools import lru_cache
from pathlib import Path

import numpy as np

from app.ml.catalog import CAREERS, SKILLS

ARTIFACTS = Path(__file__).parent / "artifacts"
CORE_SKILLS = 12
MIN_DEMAND = 0.12


@lru_cache
def load_models() -> dict:
    with np.load(ARTIFACTS / "models.npz") as file:
        return {name: file[name] for name in file.files}


@lru_cache
def load_careers() -> dict:
    return json.loads((ARTIFACTS / "careers.json").read_text())


@lru_cache
def load_model_card() -> dict:
    return json.loads((ARTIFACTS / "model_card.json").read_text())


@lru_cache
def load_matching_test() -> dict:
    return json.loads((ARTIFACTS / "matching.json").read_text())


def to_vector(skills: set[str]) -> np.ndarray:
    return np.array([float(name in skills) for name in load_models()["skills"]])


def match_careers(skills: set[str]) -> dict[str, float]:
    """Probability for each career, based on people with similar skills."""
    models = load_models()
    scores = models["career_weights"] @ to_vector(skills) + models["career_constant"]
    probabilities = np.exp(scores - scores.max())
    probabilities /= probabilities.sum()
    return dict(zip(models["careers"].tolist(), probabilities.tolist(), strict=True))


def skill_scores(career: str, known: set[str]) -> dict[str, float]:
    """How likely does somebody with this career and these skills know each skill?"""
    models = load_models()
    is_career = (models["careers"] == career).astype(float)
    scores = models["skill_weights"] @ np.concatenate([is_career, to_vector(known), [1.0]])
    return dict(zip(models["skills"].tolist(), (1 / (1 + np.exp(-scores))).tolist(), strict=True))


def core_skills(career: str, known: set[str]) -> list[dict]:
    """The most used skills of a career.

    From a group of alternatives (React, Vue, Angular) only one is needed: the one the person
    knows, otherwise the one that fits best to the other skills (Spring Boot if you know Java).
    It weighs as much as the share of people who use any of the group."""
    facts = load_careers()[career]
    demand, likely = facts["demand"], skill_scores(career, known)
    ranked = sorted(demand, key=lambda s: (-(s in known), -likely[s]))
    groups_used, chosen = set(), []
    for skill in ranked:
        group = SKILLS[skill].group
        weight = facts["groups"][group] if group else demand[skill]
        if weight < MIN_DEMAND or group in groups_used:
            continue
        if group:
            groups_used.add(group)
        chosen.append(
            {"id": skill, "demand": demand[skill], "weight": weight, "known": skill in known}
        )
    chosen.sort(key=lambda s: -s["weight"])
    return chosen[:CORE_SKILLS]


def readiness(career: str, known: set[str]) -> int:
    """Share of the core skills that is known, weighted with how often they are used."""
    core = core_skills(career, known)
    total = sum(s["weight"] for s in core)
    return round(100 * sum(s["weight"] for s in core if s["known"]) / total)


def suggest_skills(career: str, known: set[str], limit: int = 8) -> list[dict]:
    """Skills that people with this career and these skills usually have as well."""
    models = load_models()
    names = models["skills"].tolist()
    probability = skill_scores(career, known)
    used_groups = {SKILLS[s].group for s in known if s in SKILLS} - {""}

    suggestions = []
    for name in sorted(probability, key=probability.get, reverse=True):
        skill, i = SKILLS[name], names.index(name)
        if skill.id in known or skill.group in used_groups:
            continue
        # The known skills that raise this suggestion the most are the reason for it.
        effects = models["skill_weights"][i, len(CAREERS) : -1] * to_vector(known)
        reasons = [names[j] for j in np.argsort(-effects)[:2] if effects[j] > 0.2]
        suggestions.append(
            {
                "id": skill.id,
                "probability": round(probability[name], 3),
                "because": reasons,
            }
        )
        if skill.group:
            used_groups.add(skill.group)
        if len(suggestions) == limit:
            break
    return suggestions


def career_name(career: str) -> str:
    return CAREERS[career]["name"]
