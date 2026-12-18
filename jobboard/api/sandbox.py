from datetime import timedelta

from django.conf import settings
from django.contrib.auth import login
from django.db import connection, transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import Throttled
from rest_framework.throttling import SimpleRateThrottle

from accounts.models import DemoSandbox, EmployerProfile, JobSeekerProfile, Notification, User
from jobs.models import Job

DEMO_SESSION_KEY = "jobboard_demo"
DEMO_JOB_LIMIT = 25
DEMO_ALERT_LIMIT = 10
DEMO_NOTE_LIMIT = 20
DEMO_EVENT_LIMIT = 50

# Database-scoped transaction lock. Capacity is enforced even with concurrent workers.
CAPACITY_LOCK_ID = 0x4A4F42424F415244


class DemoRoleSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=User.Role.choices)


class SampleResumeSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200, default="Sample resume")


class DemoStartThrottle(SimpleRateThrottle):
    """Bound anonymous creation and resets independently of role switching."""

    scope = "demo_start"
    rate = "4/minute"

    def get_cache_key(self, request, view):
        if getattr(request, "demo_sandbox", None) is not None and view.action == "demo":
            return None
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


def jobs_for_user(queryset, user):
    if settings.DEMO_MODE:
        sandbox_id = getattr(user, "demo_sandbox_id", None)
        if sandbox_id is None:
            return queryset.none()
        return queryset.filter(employer__user__demo_sandbox_id=sandbox_id)
    return queryset.filter(employer__user__demo_sandbox__isnull=True)


@transaction.atomic
def cleanup_expired_sandboxes(limit=10):
    rows = DemoSandbox.objects.filter(expires_at__lte=timezone.now()).order_by("expires_at", "pk")
    ids = list(rows.select_for_update(skip_locked=True).values_list("pk", flat=True)[:limit])
    if ids:
        DemoSandbox.objects.filter(pk__in=ids).delete()
    return len(ids)


@transaction.atomic
def create_sandbox():
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_advisory_xact_lock(%s)", [CAPACITY_LOCK_ID])
    cleanup_expired_sandboxes()
    if DemoSandbox.objects.count() >= settings.DEMO_CAPACITY:
        raise Throttled(wait=60, detail="Demo capacity is currently full. Try again shortly.")

    sandbox = DemoSandbox.objects.create(expires_at=timezone.now() + timedelta(seconds=settings.DEMO_TTL_SECONDS))
    employer, candidate = [
        User.objects.create_user(
            username=f"trial-{sandbox.pk.hex}-{role}",
            email=f"{sandbox.pk.hex}-{role}@example.invalid",
            role=role,
            is_email_verified=True,
            demo_sandbox=sandbox,
        )
        for role in (User.Role.EMPLOYER, User.Role.JOBSEEKER)
    ]
    company = EmployerProfile.objects.create(
        user=employer, company_name="Beacon Design Co.",
        company_description="Fictional UK product studio for this private demo.",
    )
    JobSeekerProfile.objects.create(
        user=candidate, full_name="Alex Morgan (sample)", education="BSc Computer Science",
        skills="Accessibility, Product design, Python",
    )
    Job.objects.bulk_create([
        Job(employer=company, title="Product Designer", location="London", experience_level="mid",
            min_salary=50000, max_salary=65000, required_skills="Product design, Accessibility",
            description="Design accessible workflows for a fictional team."),
        Job(employer=company, title="Platform Engineer", location="Remote", experience_level="senior",
            min_salary=70000, max_salary=95000, required_skills="Python, PostgreSQL",
            description="Build dependable internal tools with Python and PostgreSQL.",
            cover_letter_required=True),
    ])
    Notification.objects.bulk_create([
        Notification(user=account, title="Demo email verified",
                     message="This fictional account is ready. Verification was simulated and no email was sent.")
        for account in (employer, candidate)
    ])
    return sandbox


@transaction.atomic
def sign_in_demo(request, role, reset=False):
    """Reuse the workspace saved in this authenticated browser session."""
    sandbox = request.demo_sandbox
    if sandbox and reset:
        sandbox.delete()
        sandbox = None
    if sandbox is None:
        sandbox = create_sandbox()

    persona = sandbox.users.get(role=role)
    login(request, persona)
    # Django flushes the session when the user ID changes. Bind after login.
    request.session[DEMO_SESSION_KEY] = str(sandbox.pk)
    request.session.set_expiry(sandbox.expires_at)
    request.demo_sandbox = sandbox
    return sandbox
