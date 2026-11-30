# EventHub — end-to-end testing project (CSE731, Term I 2026-27)

EventHub is a campus event-booking web app: organizers publish events, attendees book and cancel
tickets. This repository holds the application **and** its end-to-end test suite, written with
**Playwright** and run on **Chromium, Firefox and WebKit**.

| Layer | Technology |
|-------|------------|
| Web UI | React 18 + React Router, built with Vite |
| Application server | Node.js 20+ / Express 4, JWT auth, bcrypt password hashing |
| Database | PostgreSQL 14+ (`pg` driver, parameterised SQL) |
| Tests | Playwright Test 1.65 (UI + HTTP API), direct SQL checks with `pg` |

Report: [`report/IMT2023120_IMT2023122_IMT2023527.pdf`](report/IMT2023120_IMT2023122_IMT2023527.pdf) ·
Requirements used as the test basis: [`docs/requirements.md`](docs/requirements.md)

## Repository layout

```
server/   Express API  (src/routes: auth, events, bookings; db/schema.sql; scripts/reset-db.js)
client/   React single-page app (src/pages, src/api.js, src/validation.js)
e2e/      Playwright suite
  tests/api/   bypass.spec.ts (value / parameter / control-flow bypass), authz.spec.ts
  tests/ui/    auth, workflow, validation, bypass-ui, network, unauthorized
  helpers/     API, DB and UI helpers; global-setup.ts reseeds the test database
  results/     run1-baseline.json (before fixes), run2-after-fixes.json
docs/     requirements.md
report/   project report (PDF) and the script that builds it
```

## Setup

Prerequisites: Node.js 20 or newer, a running PostgreSQL 14+ server.

```bash
npm run setup                          # installs server, client and test deps + Playwright browsers
cp server/.env.example server/.env     # then edit DATABASE_URL if your Postgres needs a user/password
npm run db:reset                       # creates the "eventhub" database with demo data
```

If your PostgreSQL needs credentials, also edit `DATABASE_URL` in `server/.env.test`
(e.g. `postgres://postgres:postgres@localhost:5432/eventhub_test`). The databases are created
automatically if they do not exist.

## Run the app

```bash
npm run start:server     # API on http://localhost:4000
npm run start:client     # UI on  http://localhost:5173
```

Demo accounts (password `Passw0rd1`): `olivia@eventhub.test` (organizer),
`arjun@eventhub.test` (attendee).

## Run the tests

```bash
npm test                 # all projects: api, chromium, firefox, webkit
npm run test:report      # open the HTML report of the last run
```

Playwright starts its own API (port 4010, database `eventhub_test`) and UI (port 5180), so the
tests never touch your development data. `global-setup.ts` reseeds `eventhub_test` before each run.
Run one browser with `cd e2e && npx playwright test --project=api --project=chromium`.

## What is tested

64 test cases: 26 run at the HTTP level once, 38 run in the UI on each of the three browsers
(26 + 38 x 3 = 140 executions per run).

| Suite | Cases | Focus |
|-------|------:|-------|
| `ui/auth` | 6 | registration, login, logout, session persistence, redirect-after-login |
| `ui/workflow` | 5 | create / edit / book / cancel / delete, each verified in PostgreSQL |
| `ui/validation` | 8 | inline form errors, boundary values, no request on invalid input |
| `api/bypass` + `ui/bypass-ui` | 21 + 5 | **bypass testing** (value, parameter and control-flow level) |
| `ui/network` | 7 | aborted, failed, slow and lost requests; offline mode |
| `api/authz` + `ui/unauthorized` | 5 + 7 | missing / expired / forged tokens, session tampering, role and owner checks |

## Results

| Run | Executions | Passed | Failed |
|-----|-----------:|-------:|-------:|
| Run 1 — baseline (commit `1e4d726`) | 140 | 131 | 9 |
| Run 2 — after fixes (commit `8efb639`) | 140 | 140 | 0 |
| Stability check (`--repeat-each=3`) | 420 | 420 | 0 |

The 9 baseline failures came from 7 defects (BUG-01 to BUG-07), all found by the bypass and
workflow tests and fixed in `8efb639`. Details are in the report.

## Team

Sasank (IMT2023120) · R. Sreenivasa Raju (IMT2023122) · Thrilochan (IMT2023527)
