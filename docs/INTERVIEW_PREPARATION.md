# Resume and interview preparation

Read the code before you use this. If you cannot explain a line below in your own words, look at
the file that is named next to it.

## Resume entry

**SkillPath AI: Career Match and Learning Plan** | Python, FastAPI, React, TypeScript, PostgreSQL, scikit-learn, Docker

- Built a career planning platform that turns 22,352 survey answers into readiness scores for 14 careers and ordered learning plans with prerequisites, covered by 68 backend, 13 frontend and 6 browser tests.
- Trained a next-skill recommender with logistic regression that finds a hidden skill in its first 5 suggestions for 65.1% of unseen people, against 46.6% for a popularity list.
- Matched job requirements with resume lines by meaning using MiniLM sentence embeddings in ONNX Runtime: the right line is first in 60% of the test cases, with equal words only in 10%.

## 60-second explanation

"SkillPath helps students to plan what to learn. You upload your resume or tick your skills, and it
compares you with about 22,000 developers from the Stack Overflow survey. For each of 14 careers it shows
how many core skills you have. Then it makes a plan: the missing skills, ordered by how useful they are and
by prerequisites, with weeks from your hours per week. The recommendations come from a logistic regression
per skill. I tested it by hiding one skill from people it had never seen: it finds that skill in five
suggestions 65% of the time, and a simple popularity list only 47%. You can also compare a job with your resume:
a small transformer finds the line that fits to each requirement, even if the words are different."

## Architecture in short

React page, FastAPI route, then `advisor.py` for the math and `planner.py` for the order. Results are
calculated when needed, only the profile, plan and logs are saved.

## 20 questions and answers

1. **How does the recommender work?** One logistic regression per skill. The inputs are the career and all other skills, the output is the chance that a person also uses this skill. The highest unknown skills are suggested.
2. **How do you explain a suggestion?** In a linear model the effect of each input is weight times value. I show the two known skills with the largest effect (`suggest_skills` in `ml/advisor.py`).
3. **How did you evaluate it?** For each test person I hid one skill and checked if it is in the first 5 or 10 suggestions. This is called hit rate.
4. **What is the baseline?** Suggest the most used skills of the career. It reaches 46.6% in the first 5, my model 65.1%.
5. **What did you improve in the second version?** The career model was right in 37% of the cases, and always saying "full-stack" was right in 41%. The reason was `class_weight="balanced"`: it treats a career with 130 people like one with 9,000. I made the influence of the size a parameter and chose it on validation data. Now it is 56%, and 86% in the first three.
6. **What does the improvement cost?** Rare careers are found less often in first place. There is no free solution with this data, so the app shows several careers with their match.
7. **How do you compare a resume with a job?** Both texts are split into lines. MiniLM turns each line into 384 numbers, and the dot product of two lines is their similarity. For each requirement I show the most similar line of the resume.
8. **Why ONNX Runtime and not PyTorch?** The app only needs predictions. ONNX Runtime is small, and the model with 8 bit numbers has 23 MB.
9. **Why not collaborative filtering or a neural network?** With 74 skills a linear model is enough, needs no extra library in the app and can be explained.
10. **How do you order the plan?** `build_steps` in `services/planner.py` adds the best skill, but first its missing prerequisites. It is a depth-first walk over the prerequisite graph.
11. **What if the prerequisites had a cycle?** The plan would never end. A test builds a plan for every career and checks the order, so a cycle would fail there.
12. **How do you find skills in a resume?** A regular expression per skill with word borders. Short names like Go, R and C need care: "go" only matches as "Go" or "Golang".
13. **Is the resume saved?** No. It is read in memory and only the list of skills goes back to the browser.
14. **What is readiness?** The weight of the core skills you know divided by the weight of all 12. Alternatives count once.
15. **What is wrong with the survey data?** People choose to answer, so it is not a fair sample. Also it shows what people use, not what is hired. The app says this.
16. **How does login work?** The server checks the Argon2 hash and returns a short access token (JWT) that stays in memory, plus a refresh token in an HttpOnly cookie. JavaScript cannot read that cookie, so an XSS bug cannot steal it (`api/auth.py`).
17. **What is refresh token rotation?** Every use returns a new refresh token, and the old one ends 30 seconds later. The 30 seconds are needed because a page can be reloaded before the new cookie arrives. Without them, a fast double reload signed the user out, which I found while testing.
18. **How do you stop a user from reading data of others?** Every query filters by owner. A foreign ID gives 404, not 403, so nobody learns that it exists. There are tests for this.
19. **Why PostgreSQL and not MongoDB?** The data has clear relations and I need foreign keys, transactions and grouped queries.
20. **Why does the app run without Redis?** Redis holds only the rate limits and short caches. `core/cache.py` falls back to memory, which is fine for one server process.

## Questions about devices

- **How does the app work on different devices?** One React app with responsive Tailwind classes. Phones get a bar at the bottom, tablets a menu button, laptops a fixed menu. `frontend/e2e/devices.spec.ts` opens every page in five sizes and fails when something is too wide.
- **What makes it installable?** A manifest with name and icons, and a service worker (`frontend/public/sw.js`) that keeps the files of the app. It never saves answers of the API, because they can hold personal data.
- **Why is there a Caddy container?** Browsers give the camera, the sensors and the service worker only to HTTPS or `localhost`. Caddy makes a certificate for the home network and passes the requests to the app.

## Challenges and solutions

| Challenge | Solution |
| --- | --- |
| The career model was worse than always giving the same answer | Found the wrong assumption (all careers equally common) and made it a tested parameter |
| React, Vue and Angular all looked necessary | Groups of alternatives: only the one that fits best counts, with the weight of the whole group |
| Skill names that are normal words (Go, R, C, Express) | Own patterns with upper and lower case and tests with tricky sentences |

## Possible improvements

- Use real job postings to measure demand.
- Remind students by email when they stop learning.
- Learn the hours per skill from the study logs of the users.
