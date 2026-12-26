"""Turns the survey into a small table: one row per person, one column per skill.

    python -m ml.prepare_data survey_results_public.csv

Data: Stack Overflow Developer Survey 2025 (https://survey.stackoverflow.co), Open Database
License. The rows are anonymous. We keep only career, country, salary and skills.
"""

import sys

import pandas as pd

from app.ml.catalog import CAREERS, SKILLS

COLUMNS = ["Language", "Database", "Platform", "Webframe", "DevEnvs"]


def main() -> None:
    names = [f"{column}HaveWorkedWith" for column in COLUMNS]
    survey = pd.read_csv(
        sys.argv[1], usecols=["DevType", "Country", "ConvertedCompYearly", *names], low_memory=False
    )
    career_of = {name: key for key, career in CAREERS.items() for name in career["survey"]}
    survey["career"] = survey["DevType"].map(career_of)
    survey = survey[survey["career"].notna()]

    known = survey[names].fillna("").agg(";".join, axis=1).str.split(";").map(set)
    table = pd.DataFrame(
        {
            "career": survey["career"],
            "country": survey["Country"],
            "salary": survey["ConvertedCompYearly"],
        }
    )
    for skill in SKILLS.values():
        table[skill.id] = known.map(lambda names, wanted=skill.survey: int(wanted in names))
    table = table[table[list(SKILLS)].sum(axis=1) >= 3]
    table.to_csv("ml/people.csv.gz", index=False)
    print(len(table), "people")
    print(table["career"].value_counts())
    print(table[list(SKILLS)].sum().sort_values().head(8))


if __name__ == "__main__":
    main()
