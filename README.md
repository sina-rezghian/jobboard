# JobBoard

JobBoard connects candidates and employers through UK job search, applications and interviews. The frontend migration is incremental. Both interfaces share Django sessions and PostgreSQL data.

| Component | Responsibilities |
| --- | --- |
| `frontend/` | Next.js 16 App Router, React 19 and TypeScript. Search, job details, filters, sorting, pagination, bookmarks, sign-in, candidate and employer registration, and email verification. |
| `jobboard/api/` | Django REST Framework endpoints under `/api/v1/`. Browse the schema at `/api/v1/docs/`. |
| `jobboard/accounts/` | Role-based access, profiles, activation, sessions and notifications. |
| `jobboard/jobs/` | Listings, application tracking, recommendations, alerts, hiring decisions and interviews. |
| `jobboard/resumes/` | Private PDF uploads and permission-checked downloads. |

Application forms, resume uploads, vacancy publishing and dashboards still use Django templates. Next.js proxies those routes and their static assets so a signed-in user can continue without another login. A candidate without a resume goes to the upload form before applying. Uploading a PDF replaces the previous resume. The Django admin remains on the backend host.

## Local development

Use Python 3.11+, PostgreSQL 16 or 17, Node.js 22 or 24, and npm. Run the two services in separate terminals. The examples assume a local PostgreSQL role and database named `jobboard`. The role needs permission to create a temporary database for tests. Alternatively run `docker compose up -d db` from the repository root and use port 55432 with the local credentials configured in Compose.

### Django

From the repository root, set `DB_PASSWORD` through your shell or a private environment file when password authentication is required. Django reads exported variables. Keep the same private development `DJANGO_SECRET_KEY` between restarts to preserve sessions and verification links. Debug mode otherwise creates a new key at startup.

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

On an **isolated local database**, run `python manage.py seed_demo_data --showcase` for 30 synthetic vacancies across six employers. This optional command sets predictable demo passwords, prints credentials and may reset matching demo users. Never run it against real accounts. Registration emails print to the Django console in development. Open the link and confirm verification before signing in.

### Next.js

```bash
cd frontend
npm ci
npm run dev
```

Open [JobBoard](http://localhost:3000). Set `DJANGO_ORIGIN` in `frontend/.env.local` only if Django runs somewhere other than `http://127.0.0.1:8000`. Use a bare origin without a trailing slash. The browser uses same-origin requests. Session mutations fetch a CSRF token from `auth/session/` and send it in the request header.

The API accepts repeated `job_type` and `experience_level` values. Choices within each group match any selected value. Groups combine with the keyword, location and salary filters. Omitting `cover_letter_required` includes both options.

## Verification

Run the following from `jobboard/` with the virtual environment active and the development database configured.

```bash
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
```

From `frontend/`, stop the dev server before checking the production build.

```bash
npm run lint
npm run typecheck
npm run build
npm start
```

In another terminal under `frontend/`, run `npx playwright install chromium` or set `CHROMIUM_PATH` to an installed Chromium executable. Run `npm run test:e2e` with Django and Next.js running and the showcase dataset loaded. The tests cover desktop, tablet and phone layouts, reduced motion, search, empty results, retry, sorting and pagination.

Two additional browser tests require dedicated local accounts. Set `E2E_USERNAME` for an active candidate with no saved jobs, resume or applications, `E2E_EMPLOYER` for an active employer, and `E2E_PASSWORD` for their shared test-only password. Missing credentials skip the corresponding test. The candidate test adds and removes a bookmark. Use an isolated test database.

## Vercel and production

1. Deploy Django separately behind HTTPS. Configure the backend with `DJANGO_DEBUG=0`, a persistent `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, a TLS-capable PostgreSQL `DATABASE_URL`, and private object storage using `AWS_STORAGE_BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_S3_REGION_NAME`. Restrict access to uploaded files. Configure a real email backend and sender for activation. The production default discards mail.
2. Run `python manage.py migrate`, `python manage.py createcachetable`, `python manage.py collectstatic --noinput` and `python manage.py check --deploy`. Serve `jobboard.wsgi:application` with Gunicorn behind a trusted proxy that sets the HTTPS forwarding header.
3. Set the Vercel project root to `frontend`, select Next.js, and set `DJANGO_ORIGIN` to the public HTTPS backend origin before building. Redeploy after changing it. Keep database, storage, email and Django secrets exclusively on the backend.
4. Set Django's `FRONTEND_URL` to the canonical frontend origin and `CSRF_TRUSTED_ORIGINS` to the comma-separated list of trusted frontend origins. Include only approved hosts. Verify registration, cookies, bookmarks, form submissions and private file handling against each deployment.
5. For a separate read-only portfolio deployment, use synthetic data and `DEMO_MODE=1`. The backend restricts writes and disables Django template routes in this mode. Keep demo access disabled for real users.
