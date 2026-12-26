"""Trains both models and calculates the numbers for each career.

    python -m ml.train

Model 1 (career match): logistic regression, skills -> career.
Model 2 (next skill): one logistic regression per skill, "how likely does somebody with this
career and these other skills know it?". Both are saved as plain numbers, so the application
needs only NumPy.
"""

import json
from datetime import date

import numpy as np
import pandas as pd
from joblib import Parallel, delayed
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import train_test_split

from app.ml.catalog import CAREERS, SKILLS

ARTIFACTS = "app/ml/artifacts"
MIN_SALARIES = 20
# 41% of the people are full-stack developers and 0.6% work in security. The full share of a career makes the
# rare ones invisible, no share at all (class_weight="balanced", our first version) suggests them far too often.
SHARES = (1, 0.75, 0.5, 0.25, 0)


def fit_skill_model(x: np.ndarray, careers: np.ndarray, skill: int) -> np.ndarray:
    """Weights for [career columns, skill columns, constant]. The skill itself is left out."""
    inputs = np.hstack([careers, x])
    target = inputs[:, careers.shape[1] + skill].copy()
    inputs[:, careers.shape[1] + skill] = 0
    model = LogisticRegression(alpha=10, max_iter=300).fit(inputs, target)
    return np.append(model.coef_[0], model.intercept_)


def rank_quality(scores: np.ndarray, known: np.ndarray, hidden: np.ndarray) -> dict:
    """We hide one skill of each person. How often is it among the first suggestions?"""
    scores = np.where(known, -np.inf, scores)
    hidden_score = scores[np.arange(len(scores)), hidden]
    position = (scores > hidden_score[:, None]).sum(axis=1) + 1
    return {
        "hit_5": round(float((position <= 5).mean()), 4),
        "hit_10": round(float((position <= 10).mean()), 4),
        "mean_reciprocal_rank": round(float((1 / position).mean()), 4),
    }


def main() -> None:
    people = pd.read_csv("ml/people.csv.gz")
    skills, careers = list(SKILLS), list(CAREERS)
    x = people[skills].to_numpy(float)
    y = people["career"].map(careers.index).to_numpy()
    train, test = train_test_split(np.arange(len(x)), test_size=0.2, stratify=y, random_state=1)

    # Model 1. Choose the strength of the regularization inside the training part.
    fit, check = train_test_split(train, test_size=0.2, stratify=y[train], random_state=1)

    def career_model(rows, alpha):
        return LogisticRegression(alpha=alpha, max_iter=1000).fit(x[rows], y[rows])

    def use_share(model, rows, share):
        """Lowers the constant of common careers, in logarithms a division is a subtraction."""
        model.intercept_ -= (1 - share) * np.log(np.bincount(y[rows]) / len(rows))
        return model

    results = {}
    for alpha in (1, 10, 100):
        model = career_model(fit, alpha)
        constant = model.intercept_.copy()
        for share in SHARES:
            model.intercept_ = constant.copy()
            predicted = use_share(model, fit, share).predict(x[check])
            results[alpha, share] = (
                accuracy_score(y[check], predicted) + f1_score(y[check], predicted, average="macro")
            ) / 2
            print(alpha, share, round(results[alpha, share], 4))
    best, share = max(results, key=results.get)
    model = use_share(career_model(train, best), train, share)
    probability = model.predict_proba(x[test])
    top3 = np.argsort(-probability, axis=1)[:, :3]
    most_common = np.bincount(y[train]).argsort()[::-1]
    predicted = probability.argmax(axis=1)
    match = {
        "accuracy": round(accuracy_score(y[test], predicted), 4),
        "macro_f1": round(f1_score(y[test], predicted, average="macro"), 4),
        "top3_accuracy": round(float((top3 == y[test][:, None]).any(axis=1).mean()), 4),
        "always_most_common": {
            "accuracy": round(float((y[test] == most_common[0]).mean()), 4),
            "macro_f1": round(
                f1_score(y[test], np.full(len(test), most_common[0]), average="macro"), 4
            ),
            "top3_accuracy": round(float(np.isin(y[test], most_common[:3]).mean()), 4),
        },
        "found_per_career": {
            careers[i]: round(float((predicted[y[test] == i] == i).mean()), 3)
            for i in range(len(careers))
        },
    }

    # Model 2 on the training part, compared with "most popular in this career".
    is_career = np.eye(len(careers))[y]
    weights = np.array(
        Parallel(n_jobs=4)(
            delayed(fit_skill_model)(x[train], is_career[train], i) for i in range(len(skills))
        )
    )
    random = np.random.default_rng(1)
    hidden = np.array([random.choice(np.flatnonzero(row)) for row in x[test]])
    rest = x[test].copy()
    rest[np.arange(len(test)), hidden] = 0
    personal = np.hstack([is_career[test], rest, np.ones((len(test), 1))]) @ weights.T
    popular = np.array([x[train][y[train] == i].mean(axis=0) for i in range(len(careers))])[y[test]]
    suggestions = {
        "personal": rank_quality(personal, rest > 0, hidden),
        "popular_in_career": rank_quality(popular, rest > 0, hidden),
    }

    # Numbers for the career pages use everybody.
    alternatives: dict[str, list[str]] = {}
    for skill in SKILLS.values():
        if skill.group:
            alternatives.setdefault(skill.group, []).append(skill.id)
    facts = {}
    for i, key in enumerate(careers):
        group = people[y == i]
        by_country = group.dropna(subset=["salary"]).groupby("country")["salary"]
        salaries = by_country.agg(["count", "median"]).query("count >= @MIN_SALARIES")
        facts[key] = {
            "people": len(group),
            "demand": {s: round(float(group[s].mean()), 4) for s in skills},
            # How many use at least one of the alternatives, for example any web framework?
            "groups": {
                name: round(float(group[members].any(axis=1).mean()), 4)
                for name, members in alternatives.items()
            },
            "salaries": [
                {"country": country, "median_usd": int(row["median"]), "people": int(row["count"])}
                for country, row in salaries.sort_values("count", ascending=False).iterrows()
            ],
        }

    everybody = np.arange(len(x))
    final = use_share(career_model(everybody, best), everybody, share)
    np.savez_compressed(
        f"{ARTIFACTS}/models.npz",
        skills=np.array(skills), careers=np.array(careers),
        career_weights=final.coef_.astype(np.float32), career_constant=final.intercept_.astype(np.float32),
        skill_weights=weights.astype(np.float32),
    )  # fmt: skip
    with open(f"{ARTIFACTS}/careers.json", "w") as file:
        json.dump(facts, file)
    card = {
        "version": date.today().isoformat(),
        "people": len(people), "training_people": len(train), "test_people": len(test),
        "skills": len(skills), "careers": len(careers),
        "career_share": share, "career_match": match, "suggestions": suggestions,
    }  # fmt: skip
    with open(f"{ARTIFACTS}/model_card.json", "w") as file:
        json.dump(card, file, indent=2)
    print(json.dumps(card, indent=1))


if __name__ == "__main__":
    main()
