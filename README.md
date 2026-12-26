# SkillPath AI: Career Match and Learning Plan

SkillPath compares your skills with 22,352 developers, shows how ready you are for 14 careers, and
makes a learning plan with the missing skills in the right order. It also checks real job descriptions.

![Learning plan](docs/screenshots/plan.png)

| Career | Job check | Job and resume |
| --- | --- | --- |
| ![Career](docs/screenshots/career.png) | ![Job check](docs/screenshots/jobs.png) | ![Job and resume](docs/screenshots/compare.png) |

## Features

- **Skill profile** by clicking, or read from a resume (PDF or text). The resume is not saved.
- **Career match** for 14 careers and a readiness score based on the core skills of each career.
- **Alternatives count once:** if you know Vue, the plan does not ask for React and Angular.
- **Learning plan** with prerequisites (JavaScript before React), hours, weeks, a course and a practice project per step.
- **Job and resume compared by meaning:** for every requirement the app shows the closest line of your resume, also when no word is equal.
- **Calendar export:** the plan as an iCalendar file for the phone or Google Calendar.
- **Study log** with weekly hours and streak. A finished step adds the skill to the profile.
- **Job check:** paste a job description and see the skills you have, similar ones and missing ones.
- Salaries per country from the survey, notifications, skill catalog for admins, audit log, dark theme, mobile layout.

## Machine learning results

Two logistic regression models, trained on the Stack Overflow Developer Survey 2025. Results on 4,471
people who were not used for training:

| Suggest the next skill (one skill was hidden) | SkillPath | Most popular in the career |
| --- | --- | --- |
| Hidden skill in the first 5 | **65.1%** | 46.6% |
| Hidden skill in the first 10 | **79.7%** | 62.0% |

| Guess the career from the skills (14 careers) | SkillPath | Always the most common |
| --- | --- | --- |
| Correct in the first 3 | **85.6%** | 67.9% |
| Correct in first place | **56.3%** | 40.7% |
| Average F1 of all careers | **0.34** | 0.04 |

| Find the line of a resume that covers a requirement (30 requirements, 60 lines) | SkillPath | Equal words (TF-IDF) |
| --- | --- | --- |
| Right line in first place | **60%** | 10% |

**What the first version did wrong:** it was trained with balanced class weights, as if every career had the
same number of people. It was right in only 37% of the cases, worse than always answering "full-stack". Now the
training script also tests how much the size of a career should count (`SHARES` in `ml/train.py`) and takes the best
value on validation data. **The price:** rare careers like testing are almost never in first place, so the app always shows
more than one career.

The resume is compared with MiniLM, a small transformer that turns a sentence into 384 numbers. The test pairs
(`ml/requirement_pairs.csv`) were written by us, so they show the difference to equal words, but not how good it is for every resume.

Limits: the survey shows what people use, not what employers ask for. It has no questions about Git,
testing or communication. The hours per skill are an estimate, not data.

## Technology

| Part | Used |
| --- | --- |
| Frontend | React 19, TypeScript, Tailwind CSS, TanStack Query, Vite |
| Backend | Python 3.13, FastAPI, SQLAlchemy 2, Alembic, Pydantic |
| Database | PostgreSQL 17, Redis (optional: cache and rate limits) |
| Machine learning | scikit-learn for training, NumPy for predictions, MiniLM transformer with ONNX Runtime for sentences |
| Resume reading | pypdf |
| Testing | Pytest with a real PostgreSQL, Vitest, Playwright |
| Delivery | Docker, Docker Compose, GitHub Actions |

## Architecture

```mermaid
flowchart LR
  B[React app] -->|JSON| A[FastAPI routes]
  A --> T[Find skills in text]
  A --> J[Compare job and resume] --> N[MiniLM sentence network]
  A --> M[Advisor: match, readiness, suggestions]
  A --> P[Planner: order and weeks]
  P --> M
  M --> F[(Model weights and career statistics)]
  A --> D[(PostgreSQL)]
```

The two career models are small matrices in `models.npz`, so a prediction is one multiplication and needs no
extra service. scikit-learn is only needed for training.

## Database

```mermaid
erDiagram
  USERS ||--|| PROFILES : has
  USERS ||--o{ USER_SKILLS : knows
  SKILL_INFO ||--o{ USER_SKILLS : describes
  USERS ||--o| PLANS : follows
  PLANS ||--o{ PLAN_STEPS : contains
  USERS ||--o{ STUDY_LOGS : writes
  USERS ||--o{ JOB_CHECKS : saves
  USERS ||--o{ NOTIFICATIONS : receives
  USERS ||--o{ REFRESH_TOKENS : has
  USERS ||--o{ AUDIT_LOGS : causes
```

## Run it

### With Docker (easiest)

```bash
cp .env.example .env
```

Fill in `JWT_SECRET`, `POSTGRES_PASSWORD` and `DEMO_PASSWORD` in `.env`, then:

```bash
docker compose up --build -d
```

```bash
docker compose exec app python -m app.cli seed
```

Open http://localhost:8000. Demo accounts: `student@example.com` and `admin@example.com`.

### On a phone, tablet or another computer

1. Connect both devices to the same Wi-Fi and open **Settings** in the app.
2. Type the IP address of the computer (Windows: `ipconfig`, Linux: `hostname -I`) and scan the QR code with the phone.
3. The phone opens `https://<IP address>:8404`. The first time it warns about the certificate, because the
   computer made it itself: choose "Advanced" and continue.

The layout changes with the screen: a bar at the bottom on phones, a menu button on tablets, a fixed menu on laptops.
"Add to Home Screen" puts the app on the phone. A real installation with an offline copy needs a trusted certificate,
so it works on `localhost` and after a deployment. A browser test opens every page in five sizes, from 360 to 1920 pixels.
If the phone finds no page, allow port 8404 in the firewall of the computer.

### Without Docker

You need Python 3.13, Node 22 and PostgreSQL. Create a database called `skillpath` and set
`DATABASE_URL` and `JWT_SECRET` in `.env`.

```bash
cd backend && python -m venv .venv && source .venv/bin/activate && pip install -r requirements-dev.txt
```

```bash
alembic upgrade head && python -m app.cli seed && uvicorn app.main:app --reload
```

In a second terminal:

```bash
cd frontend && npm install && npm run dev
```

Open http://localhost:5173.

### Environment variables

| Name | Needed | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL address |
| `JWT_SECRET` | yes | At least 32 random characters |
| `ENVIRONMENT` | no | `production` turns on secure cookies (needs HTTPS) |
| `REDIS_URL` | no | Without it, cache and limits stay in memory |
| `DEMO_PASSWORD` | no | Password for the demo accounts |

## Tests

```bash
cd backend && pytest
```

```bash
cd frontend && npm test
```

```bash
cd frontend && BASE_URL=http://localhost:8000 DEMO_PASSWORD=your-demo-password npm run e2e
```

`pytest` needs a PostgreSQL server at `postgres:postgres@localhost:5432` (or set
`TEST_DATABASE_URL`). See [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md) for the last results.

## API

Interactive documentation is at `/api/docs`. Main routes (all start with `/api/v1`):

| Method and path | What |
| --- | --- |
| `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` | Sessions |
| `GET /skills`, `PUT /skills/{id}` | Skill catalog (change: admin) |
| `GET, PUT /profile`, `POST /profile/extract` | My skills, read a resume |
| `GET /careers`, `GET /careers/{id}` | Match, readiness, core skills, suggestions, salaries |
| `GET, POST /plan`, `PATCH /plan/steps/{id}` | Learning plan |
| `POST /study-logs` | Save study time |
| `GET /plan/calendar.ics` | Open steps for a calendar |
| `GET, POST /jobs`, `DELETE /jobs/{id}` | Job check |
| `POST /jobs/{id}/compare` | Requirements next to the lines of a resume |
| `GET /dashboard`, `/model-card` | Overview, model quality |
| `/admin/users`, `/admin/audit` | Administration |

## Train the model again

`backend/ml/people.csv.gz` holds the prepared answers, so this is enough (about 10 seconds):

```bash
cd backend && python -m ml.train
python -m ml.test_matching   # tests the comparison of job and resume
```

`ml/prepare_data.py` creates that file from the public survey results.

## Deploy and publish

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and [docs/GITHUB.md](docs/GITHUB.md). More about the
decisions is in [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md).

## License

MIT for the code. The survey data is from Stack Overflow, Open Database License (ODbL).
