import uuid

from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models
from resumes.validation import private_resume_name, validate_resume


class DemoSandbox(models.Model):
    """Short-lived workspace owned by a browser session."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    expires_at = models.DateTimeField(db_index=True)


class User(AbstractUser):
    class Role(models.TextChoices):
        EMPLOYER = "employer", "Employer"
        JOBSEEKER = "jobseeker", "Job Seeker"

    demo_sandbox = models.ForeignKey(
        DemoSandbox, on_delete=models.CASCADE, related_name="users", null=True, blank=True,
    )
    email = models.EmailField(unique=True)
    role = models.CharField(max_length=20, choices=Role.choices, blank=True)
    is_email_verified = models.BooleanField(default=False)
    sms_activation_code = models.CharField(max_length=6, blank=True, null=True)
    sms_activation_sent_at = models.DateTimeField(blank=True, null=True)

    class Meta(AbstractUser.Meta):
        constraints = [
            models.UniqueConstraint(fields=["demo_sandbox", "role"], name="one_user_per_demo_role"),
        ]

    def __str__(self):
        return self.username


class EmployerProfile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    company_name = models.CharField(max_length=100)
    company_description = models.TextField(blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True, null=True)
    website = models.URLField(blank=True, null=True)

    def __str__(self):
        return self.company_name


class JobSeekerProfile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    full_name = models.CharField(max_length=100)
    education = models.CharField(max_length=100, blank=True, null=True)
    skills = models.TextField(blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True, null=True)
    resume = models.FileField(upload_to=private_resume_name, validators=[validate_resume], blank=True, null=True)

    def __str__(self):
        return self.full_name


class Notification(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=200)
    message = models.TextField(blank=True, null=True)
    url = models.CharField(max_length=300, blank=True, null=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Notification({self.user_id}): {self.title}"
