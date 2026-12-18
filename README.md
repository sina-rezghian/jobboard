# JobBoard

A full-stack recruitment platform connecting employers and job seekers through role-based workflows, job discovery, resume management, and application tracking.

Built with Django and PostgreSQL as a collaborative Computer Science project.

## Overview

JobBoard provides a centralized recruitment workflow, from publishing job vacancies and discovering career opportunities to submitting applications, reviewing candidates, and scheduling interviews.

The platform includes distinct employer and job seeker dashboards, custom authentication, relational data modeling, notifications, and profile-based job recommendations.

## Key Features

### Employers

- Create and manage job listings.
- Define salary ranges, required skills, experience levels, and benefits.
- Review submitted applications and candidate resumes.
- Schedule interviews and update application statuses.
- Manage recruitment workflows and application notes.
- Access a dedicated employer dashboard.

### Job Seekers

- Create and manage professional profiles.
- Upload and manage resumes.
- Search and filter job opportunities.
- Submit applications and track their status.
- Save interesting vacancies.
- Configure personalized job alerts.
- Discover recommended jobs based on skills and education.
- Receive in-app notifications.

### Authentication and Account Management

- Custom Django user model.
- Role-based registration and authorization.
- Session-based authentication.
- Token-based email account activation.
- Simulated SMS verification for local development.
- Separate employer and job seeker profiles.

## Technology Stack

| Layer | Technologies |
|---|---|
| Backend | Python, Django |
| Frontend | Django Templates, HTML, CSS, JavaScript |
| Database | PostgreSQL |
| Data Access | Django ORM |
| Authentication | Django Authentication, Sessions |
| Testing | Django Test Framework |
| Version Control | Git, GitHub |

## Architecture

The application is organized into three core Django applications:

- **accounts** — Authentication, user profiles, account activation, and notifications.
- **jobs** — Job listings, applications, dashboards, recommendations, alerts, and recruitment workflows.
- **resumes** — Resume upload and management.

The backend uses relational database models, custom managers, querysets, and database constraints to support application integrity and structured data access.

## Project Structure

```text
jobboard/
├── README.md
└── jobboard/
    ├── accounts/
    ├── jobs/
    ├── resumes/
    ├── jobboard/
    │   ├── settings.py
    │   ├── urls.py
    │   ├── asgi.py
    │   └── wsgi.py
    ├── templates/
    ├── static/
    ├── scripts/
    ├── .env.example
    ├── requirements.txt
    └── manage.py
```

## Getting Started

### Prerequisites

- Python 3.11+
- PostgreSQL
- Git
- pip

### 1. Clone the Repository

```bash
git clone https://github.com/sina-rezghian/jobboard.git
cd jobboard/jobboard
```

### 2. Create a Virtual Environment

```bash
python3 -m venv .venv
source .venv/bin/activate
```

On Windows PowerShell:

```powershell
.venv\Scripts\Activate.ps1
```

### 3. Install Dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure Environment Variables

Copy `.env.example` to `.env` and configure your PostgreSQL database.

```env
DJANGO_DEBUG=1
DJANGO_SECRET_KEY=replace-with-a-secure-secret
DJANGO_ALLOWED_HOSTS=127.0.0.1,localhost

DB_ENGINE=django.db.backends.postgresql
DB_NAME=jobboard_db
DB_USER=job_user
DB_PASSWORD=your-database-password
DB_HOST=localhost
DB_PORT=5432

SMS_ACTIVATION_TTL_SECONDS=600
SESSION_COOKIE_AGE=3600
```

On macOS or Linux, export the environment variables:

```bash
set -a
source .env
set +a
```

On Windows, configure the equivalent environment variables in PowerShell.

Create the PostgreSQL database and user before applying migrations. See `POSTGRES_SETUP.md` for additional database configuration instructions.

### 5. Apply Database Migrations

```bash
python manage.py migrate
```

### 6. Run the Application

```bash
python manage.py runserver
```

Visit:

- Application: http://127.0.0.1:8000/
- Admin dashboard: http://127.0.0.1:8000/admin/

To create an administrator account:

```bash
python manage.py createsuperuser
```

## Demo Data

Populate the local development database with sample employers, job seekers, vacancies, and applications:

```bash
python manage.py seed_demo_data
```

Demo data is intended for local development and testing only.

## Testing

Run Django's built-in checks and test suite:

```bash
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
```

The PostgreSQL test user may require permission to create a temporary test database.

## Development and Production Considerations

The existing email and SMS simulation workflows are intended for development and demonstrations.

Before public deployment:

- Configure a secure production secret key.
- Disable Django debug mode.
- Configure allowed hosts and trusted origins.
- Use a production PostgreSQL database.
- Move uploaded resumes to private, persistent object storage.
- Replace local file-based logging with production logging.
- Configure a real email provider or restrict activation to demo accounts.
- Validate authentication, authorization, file access, and deployment settings.

## Roadmap

The next development phase focuses on transforming JobBoard into a modern API-driven recruitment platform.

- [ ] Django REST Framework API
- [ ] Next.js and TypeScript frontend
- [ ] Modern, responsive employer and candidate dashboards
- [ ] Secure production authentication
- [ ] Persistent private resume storage
- [ ] Cloud PostgreSQL integration
- [ ] Automated API and browser testing
- [ ] CI/CD pipeline
- [ ] Vercel deployment
- [ ] Public demonstration environment

## Contributors

Developed as a collaborative academic project.

- [Sina Rezghian](https://github.com/sina-rezghian)
- [Project Contributors](https://github.com/sina-rezghian/jobboard/graphs/contributors)

## Portfolio

Explore more of my technical and software engineering projects:

[Technical Portfolio](https://sina-rezghian.github.io/)
