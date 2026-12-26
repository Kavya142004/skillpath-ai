# Project plan

**Problem.** Students see hundreds of technologies and do not know which ones matter for the job they want, what to learn first, or how far away they are.

**Solution.** Compare the skills of the student with real developers of each career and turn the difference into an ordered plan with weeks.

**Users.** Students and career changers, and an administrator who keeps the skill catalog.

## Functional requirements

1. Skill profile with levels, from a list or a resume.
2. Career match and readiness for 14 careers.
3. Suggestions for the next skill with a reason.
4. Ordered plan with prerequisites, hours and weeks.
5. Study log, streak and progress.
6. Check of job descriptions, also against the full text of a resume.

## Non-functional requirements

- Privacy: the resume is read in memory and never saved.
- Honest numbers: the app shows the comparison with simple baselines, also where they win.
- Security: Argon2 password hashes, short access tokens, rotating refresh cookies, rate limits, audit log. Data of other users answers 404.

## Readiness

The core of a career is the 12 most used skills. From a group of alternatives (React, Vue, Angular) only
one counts. Readiness is the weight of the known core skills divided by the weight of all of them. The
weight is the share of people in the career who use the skill or an alternative.

## Order of the plan

The planner takes the best skill whose prerequisites are known. The score is the weight in the career
plus the probability from the model. If a prerequisite is missing, it is added first.

## Folder structure

```
backend/
  app/ml/         skill catalog, trained weights, career match
  app/services/   find skills in text, build the plan
  ml/             data preparation and training
  app/api/        routes: check input and owner, call services
  app/db/         tables and database session
  app/core/       settings, security, errors, cache, logging
  alembic/        database migrations
  tests/
frontend/src/     pages, components, lib, test
frontend/e2e/     browser test
```
