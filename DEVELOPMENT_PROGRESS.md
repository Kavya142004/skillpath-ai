# Development progress

| Phase | Status |
| --- | --- |
| 1 Planning and architecture | Done |
| 2 Frontend | Done |
| 3 Backend | Done |
| 4 Database | Done |
| 5 Machine learning | Done |
| 6 Security and performance | Done |
| 7 Testing | Done |
| 8 Docker | Done. Online deployment: **not done**, needs your hosting account |
| 9 Documentation | Done. Publishing: `docs/GITHUB.md` |
| 10 Resume and interview | Done |

## Last test run

| Tests | Result |
| --- | --- |
| Backend (Pytest, PostgreSQL 17) | 68 passed |
| Frontend (Vitest) | 13 passed |
| Browser (Playwright, against the Docker container) | 6 passed |
| Docker image | builds, container is healthy, migrations and seed work |

## Version 2: weak points and what was done

| Weak point | Change | Result |
| --- | --- | --- |
| Career match was right in 37% of the cases, a constant answer in 41% | The size of a career is now a tested parameter instead of balanced weights | 56.3% in first place, 85.6% in the first three |
| Resumes were only searched for names of skills | MiniLM compares each requirement with the lines of the resume | right line first in 60% of 30 own examples, 10% with equal words |
| The plan was only inside the app | Export as iCalendar file | tested |
| Only a website for a laptop | Layouts for phone, tablet and large screens, installable app, HTTPS in the home network with QR code | every page tested in five sizes |

## Known limits

- No password reset by email (needs a mail provider).
- Skill search uses a fixed list of names, so unusual spellings are missed.
- The hours per skill are estimates.
- Career match is correct in first place for 56% of people (86% in the first three), rare careers are seldom first.
- The comparison of job and resume finds the right line in 60% of our own examples. It is a hint, not a result.
- The GitHub Actions workflow had not run on GitHub yet when this was written. The linter, the tests and the Docker build were run by hand.

## Next step

Publish to GitHub and deploy (see `docs/GITHUB.md` and `docs/DEPLOYMENT.md`).
