# JobBoard deployment

The portfolio runs on two GitHub-linked Vercel projects. Use the existing Neon database reserved for synthetic portfolio data. Keep the portfolio database independent from any real-user deployment.

| Project | Root directory | Framework | Production branch |
| --- | --- | --- | --- |
| `jobboard-portfolio-demo` | `frontend` | Next.js | `portfolio-demo` |
| `jobboard-portfolio-api` | `jobboard` | Django | `portfolio-demo` |

Public frontend at [jobboard-portfolio-demo.vercel.app](https://jobboard-portfolio-demo.vercel.app/). The Vercel dashboard shows the backend project’s production origin.

## Configure the existing projects

1. In the Django project's Production environment, keep the existing secret bindings for `DATABASE_URL` (the dedicated Neon database with TLS) and `DJANGO_SECRET_KEY`. The secret key should remain stable across deployments. Set `DEMO_MODE=1` and `DJANGO_DEBUG=0`.
2. Set `FRONTEND_URL` and `CSRF_TRUSTED_ORIGINS` to `https://jobboard-portfolio-demo.vercel.app`. Set `DJANGO_ALLOWED_HOSTS` to the exact backend production hostname and the frontend hostname, comma separated. Preview deployments need their own database and explicitly trusted frontend origins if interactive login is required.
3. In the frontend project's Production environment, set `DJANGO_ORIGIN` to the Django production HTTPS origin with no trailing slash. The browser requests the frontend's origin. The Next.js proxy forwards requests, cookies and responses to Django. Vercel Deployment Protection must permit the frontend service to reach the deployed API.
4. Save the settings and deploy the reviewed commit from `portfolio-demo`. The Django build runs migrations and cache table creation inside a PostgreSQL transaction, with an advisory lock to serialize concurrent builds. Production builds enable this automatically. If a separate preview database needs setup, set `PORTFOLIO_MIGRATE_PREVIEW=1` on that preview alone. Never point preview builds at the portfolio production database.
5. Check `GET /api/v1/health/` through the public frontend. A healthy endpoint returns `{"status":"ok"}`. Review the deployment and validation checks for the exact published commit. The Playwright workflow starts a fresh sandbox and runs the interactive scenario against the public domain.

Django deploys generated sample resumes directly from synthetic fixtures. Public sandbox workflows prohibit real-file uploads and outgoing email or SMS. A normal production deployment requires private object storage and a real email provider. See the [README](../README.md) for normal production prerequisites.

## Verify from a machine that reaches the public URL

```bash
cd frontend
npm ci
npx playwright install chromium
E2E_DEMO=1 E2E_BASE_URL=https://jobboard-portfolio-demo.vercel.app \
  npm run test:e2e -- tests/demo.spec.ts
```

Open the API schema at `/api/v1/schema/`. Health results expose a readiness status without database connection details. Application logs go to the server output. Use the Vercel project Runtime Logs and Neon monitoring for diagnosis. Review current Vercel usage limits before raising the sandbox resource limits.

## Portfolio maintenance

Expired sandboxes become inaccessible at the end of their lifetime. New sandbox creation sweeps expired state. Operators can run `python manage.py cleanup_demo_sandboxes` with the portfolio settings and database supplied in the shell. Running `python manage.py clearsessions` removes expired Django sessions. Schedule both commands on a trusted runner if cleanup must occur when nobody visits the demo.
