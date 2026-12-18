# JobBoard

JobBoard connects candidates and employers through a UK job board, resume management, applications and interviews. The Next.js workspaces share a Django REST API and a PostgreSQL database.

[Public portfolio demo](https://jobboard-portfolio-demo.vercel.app/) · [Development PR](https://github.com/sina-rezghian/jobboard/pull/2) · [Feature parity inventory](docs/feature-parity.md) · [Deployment guide](docs/deployment.md)

## Explore the demo

Choose **Explore as Employer** to publish a fictional vacancy. Use **Switch to Candidate** in the header to find and save that vacancy, create a sample resume and apply. Switch back to review the application and schedule an interview. Return to the candidate workspace to see the status, timeline and notification. On smaller screens the switch is in **Menu**.

Your visitor session owns a temporary workspace. Changes persist across page refreshes and role switches until expiry. **Reset demo** replaces that workspace with fresh fictional data. Use fictional details in forms. Sample documents are generated within the app, and demo identities receive simulated verification and workflow notifications.

## Features

| Candidate | Employer |
| --- | --- |
| Account registration and verification, profile and password management | Company registration and verification, profile and password management |
| Search, salary and experience filters, sorting, bookmarks and recommendations | Dashboard with activity, draft vacancies, publishing and editing |
| PDF resume management, cover letters, applications and history | Applicants filtered by vacancy or status, candidate profiles and authorized resumes |
| Interview details, timeline, job alerts and notification inbox | Evaluation notes, interview scheduling, status changes, rejection and notifications |

## Screenshots

| Job search | Candidate workspace | Employer workspace |
| --- | --- | --- |
| ![Job search with filters and listings](docs/screenshots/jobs.webp) | ![Candidate dashboard with application activity](docs/screenshots/candidate.webp) | ![Employer dashboard with hiring activity](docs/screenshots/employer.webp) |

## Architecture

```mermaid
flowchart LR
    Browser --> Next["Next.js and React workspaces"]
    Next -->|Same-origin API proxy| Django["Django REST Framework"]
    Django -->|Sessions, profiles, jobs and recruitment records| PG[(PostgreSQL / Neon)]
    Django -->|Private files on real-user deployment| Storage[(Object storage)]
    Django -->|Synthetic PDFs in demo mode| Samples["Generated sample documents"]
    Django -->|Account and workflow messages| Delivery["Email and simulated SMS"]
```

- **Frontend** Next.js 16 App Router, React 19, TypeScript, CSS, Inter and Lucide. Interaction design follows Emil Kowalski’s guidance for responsive feedback and restrained motion.
- **Backend** Django 5.2, Django REST Framework and PostgreSQL. Django Admin stays on the backend host. The API schema is available at `/api/v1/schema/` and Swagger UI at `/api/v1/docs/`.
- **Data** Users link to candidate or employer profiles. Vacancies belong to an employer. Applications join a published vacancy and a candidate, with events, private evaluation notes and a resume snapshot. Alerts, matches, saved jobs and notifications belong to the relevant profile. Database constraints protect duplicate applications and bookmarks.
- **Public sandbox** Django binds the sandbox to an authenticated session and gives it two fictional personas. Querysets limit demo reads and writes to the sandbox and existing role and ownership rules. Expiry, reset, database-backed capacity checks and cleanup limit retained data. Uploaded files and external delivery are disabled for the public sandbox. Sample PDFs are requested through the same permission-checked download flows.
- **Real-user deployment** Django sessions and CSRF tokens secure requests. PDF uploads have type and size validation, private object keys and permission-checked downloads. Configure separate credentials, a separate database, private storage and real activation email. The cloud uses HTTPS and secure cookies when debug mode is off.

## Local setup

Use Python 3.11+, PostgreSQL 16 or 17, Node.js 22 or 24, and npm. The example uses a database and role named `jobboard`. For the repository’s Compose service run `docker compose up -d db` and use port 55432 with the local password declared in Compose.

```bash
cd jobboard
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
export DB_HOST=127.0.0.1 DB_PORT=5432 DB_NAME=jobboard DB_USER=jobboard
export FRONTEND_URL=http://localhost:3000
export CSRF_TRUSTED_ORIGINS=http://localhost:3000
python manage.py migrate
python manage.py runserver 127.0.0.1:8000
```

Supply `DB_PASSWORD` in your shell if the role requires it. A stable local `DJANGO_SECRET_KEY` preserves sessions and verification links across server restarts. In local development, email verification links print to the Django console.

In a second terminal at the repository root, run:

```bash
cd frontend
npm ci
npm run dev
```

Open [the local app](http://localhost:3000/). If the API listens on a different port, set a bare `DJANGO_ORIGIN` in `frontend/.env.local` and restart Next.js.

For a **separate local demo database**, set `DEMO_MODE=1` before starting Django. Each new demo session generates its own sample records. For normal-mode tests that require several pages of public jobs, run `python manage.py seed_demo_data --showcase` on an isolated local database. That command creates predictable test accounts and may reset passwords for matching demo users.

## Run checks

In the Django directory with the virtual environment and PostgreSQL settings active:

```bash
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
```

The PostgreSQL role needs permission to create a temporary test database. Run these commands in `frontend/`:

```bash
npm run lint
npm run typecheck
npm run build
npm start
```

Install Chromium with `npx playwright install chromium` or set `CHROMIUM_PATH` to an installed executable. Run browser tests against the live local services:

```bash
npm run test:e2e -- tests/board.spec.ts
E2E_DEMO=1 npm run test:e2e -- tests/demo.spec.ts
```

The standard suite expects the showcase fixtures. Its authenticated checks use a dedicated candidate without a resume or saved jobs, a dedicated employer, and a shared test-only password supplied via `E2E_USERNAME`, `E2E_EMPLOYER` and `E2E_PASSWORD`. The demo suite provisions its own temporary workspace. For checks against a deployment, set `E2E_BASE_URL` to that frontend origin. The production branch workflow runs the scenario after both Vercel projects report their deployments.

## Verified results

Release `98cba68` passed 39 Django tests on PostgreSQL, Django and migration checks, OpenAPI validation, ESLint, TypeScript, and the Next.js production build. Eight standard and two demo Playwright tests passed against locally served production builds.

The two demo tests also passed against the public Vercel deployment. The live scenario published a vacancy, applied with a sample PDF, scheduled an interview, verified the candidate notification after a refresh, checked an independent visitor session, and reset the original sandbox. [Production verification run](https://github.com/sina-rezghian/jobboard/actions/runs/50375219009).

## Deploy

The portfolio uses the `portfolio-demo` branch and two Vercel projects backed by a dedicated Neon database. See the [deployment guide](docs/deployment.md) for branch, migration, environment variable and verification steps. Django needs a stable secret key, exact allowed hosts and CSRF origins, and a TLS connection to PostgreSQL. Real-user deployments also need private object storage and a real email provider.

## Contributors

See the [repository contributors](https://github.com/sina-rezghian/jobboard/graphs/contributors) for attribution across the original Django project and the Next.js migration.
