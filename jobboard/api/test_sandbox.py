from datetime import timedelta
from io import StringIO

from django.contrib.sessions.backends.db import SessionStore
from django.core import mail
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import DemoSandbox, EmployerProfile, User
from jobs.models import Job


@override_settings(DEMO_MODE=True)
class DemoSandboxTests(TestCase):
    def setUp(self):
        cache.clear()
        self.a = APIClient(enforce_csrf_checks=True)
        self.b = APIClient(enforce_csrf_checks=True)
        self.tokens = {}
        self.real_employer = EmployerProfile.objects.create(
            user=User.objects.create_user(username="ordinary", email="ordinary@example.test", role="employer"),
            company_name="Ordinary company",
        )
        self.real_job = Job.objects.create(
            employer=self.real_employer, title="Ordinary vacancy", location="London",
        )

    def session(self, client):
        response = client.get("/api/v1/auth/session/")
        self.assertEqual(response.status_code, 200)
        self.tokens[client] = response.data["csrf_token"]
        return response

    def change(self, client, path, payload, method="post", expected=200):
        response = getattr(client, method)(
            f"/api/v1/{path}/", payload, format="json", HTTP_X_CSRFTOKEN=self.tokens[client],
        )
        self.assertEqual(response.status_code, expected, response.content)
        if hasattr(response, "data") and response.data and "csrf_token" in response.data:
            self.tokens[client] = response.data["csrf_token"]
        return response

    def role(self, client, role, reset=False):
        if client not in self.tokens:
            self.session(client)
        return self.change(client, "auth/reset-demo" if reset else "auth/demo", {"role": role}).data

    def test_interactive_lifecycle_and_isolation(self):
        self.assertEqual(self.a.get("/api/v1/jobs/").data["count"], 0)
        self.assertEqual(self.a.get(f"/api/v1/jobs/{self.real_job.pk}/").status_code, 404)
        employer = self.role(self.a, "employer")
        job = self.change(self.a, "vacancies", {
            "title": "Synthetic Isolation Engineer", "description": "Build fictional tools.",
            "location": "London", "is_published": True, "cover_letter_required": True,
        }, expected=201).data["id"]

        self.role(self.a, "jobseeker")
        self.assertEqual(self.a.get(f"/api/v1/jobs/{job}/").status_code, 200)
        self.change(self.a, "saved", {"job_id": job}, expected=201)
        sample = self.change(self.a, "resumes/sample", {}, expected=201).data["id"]
        sample_file = self.a.get(f"/api/v1/resumes/{sample}/download/")
        self.assertTrue(b"".join(sample_file.streaming_content).startswith(b"%PDF-"))
        app = self.change(self.a, "applications", {
            "job_id": job, "resume_id": sample, "cover_letter": "A fictional cover letter.",
        }, expected=201).data["id"]

        self.assertEqual(self.role(self.a, "employer")["user"]["id"], employer["user"]["id"])
        self.assertEqual(self.a.get(f"/api/v1/applications/{app}/").status_code, 200)
        outcome = self.change(self.a, f"applications/{app}/status", {
            "status": "interview", "interview_date": (timezone.localdate() + timedelta(days=2)).isoformat(),
            "interview_time": "12:00",
        }, method="patch").data
        self.assertEqual(outcome["status"], "interview")
        self.assertEqual(self.a.get(f"/api/v1/applications/{app}/resume/").status_code, 200)
        self.assertEqual(self.a.get(f"/api/v1/resumes/{sample}/download/").status_code, 403)

        self.role(self.a, "jobseeker")
        self.assertEqual(self.a.get(f"/api/v1/applications/{app}/").data["status"], "interview")
        notices = self.a.get("/api/v1/notifications/")
        self.assertTrue(any("Interview scheduled" in n["title"] for n in notices.data["results"]))
        self.assertFalse(mail.outbox)
        self.assertIn("no-store", notices["Cache-Control"])
        self.assertIn("Cookie", notices["Vary"])

        self.role(self.b, "jobseeker")
        self.assertEqual(self.b.get(f"/api/v1/jobs/{job}/").status_code, 404)
        self.change(self.b, "saved", {"job_id": job}, expected=404)
        self.change(self.b, "applications", {"job_id": job}, expected=404)
        self.assertEqual(self.b.get(f"/api/v1/applications/{app}/").status_code, 404)
        self.assertEqual(self.b.get(f"/api/v1/resumes/{sample}/download/").status_code, 404)
        self.assertEqual(self.b.get(f"/api/v1/applications/{app}/resume/").status_code, 404)
        listed = self.b.get("/api/v1/jobs/recommended/").data["results"]
        self.assertNotIn(job, [entry["id"] for entry in listed])
        self.change(self.b, "alerts", {}, expected=201)
        matches = self.b.get("/api/v1/alerts/matches/").data["results"]
        self.assertNotIn(job, [match["job"]["id"] for match in matches])

        self.role(self.b, "employer")
        self.assertEqual(self.b.get(f"/api/v1/vacancies/{job}/").status_code, 404)
        self.change(self.b, f"applications/{app}/status", {"status": "rejected"}, method="patch", expected=404)

        self.role(self.a, "employer", reset=True)
        self.assertFalse(Job.objects.filter(pk=job).exists())
        self.assertEqual(self.a.get(f"/api/v1/vacancies/{job}/").status_code, 404)
        self.assertEqual(DemoSandbox.objects.count(), 2)

    def test_csrf_unsafe_operations_and_expiration(self):
        self.assertEqual(self.a.post("/api/v1/auth/demo/", {"role": "employer"}, format="json").status_code, 403)
        self.role(self.a, "jobseeker")
        self.change(self.a, "auth/register", {}, expected=403)
        self.change(self.a, "auth/profile", {"phone": "+00000000"}, method="patch", expected=400)
        self.assertEqual(self.a.post(
            "/api/v1/resumes/", {"file": SimpleUploadedFile("personal.pdf", b"%PDF-1.4")},
            format="multipart", HTTP_X_CSRFTOKEN=self.tokens[self.a],
        ).status_code, 415)
        self.change(self.a, "resumes", {}, expected=403)
        self.change(self.a, "resumes/sample", {"title": "x" * 17000}, expected=413)
        self.assertEqual(self.a.get("/accounts/signup/").status_code, 404)

        DemoSandbox.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertIsNone(self.session(self.a).data["user"])
        self.assertEqual(self.a.get("/api/v1/dashboard/").status_code, 403)
        call_command("cleanup_demo_sandboxes", stdout=StringIO())
        self.assertFalse(DemoSandbox.objects.exists())
        self.assertFalse(Job.objects.filter(employer__user__demo_sandbox__isnull=False).exists())
        self.assertTrue(Job.objects.filter(pk=self.real_job.pk).exists())

    @override_settings(DEMO_CAPACITY=1)
    def test_capacity_leaves_other_sandbox_intact(self):
        self.role(self.a, "employer")
        self.session(self.b)
        self.change(self.b, "auth/demo", {"role": "jobseeker"}, expected=429)
        self.assertEqual(DemoSandbox.objects.count(), 1)
        self.assertEqual(self.a.get("/api/v1/vacancies/").status_code, 200)

    def test_demo_records_are_hidden_if_mode_changes(self):
        self.role(self.a, "employer")
        job = Job.objects.filter(employer__user__demo_sandbox__isnull=False).first()
        with self.settings(DEMO_MODE=False):
            self.assertEqual(self.a.get(f"/jobs/{job.pk}/").status_code, 404)
            self.assertEqual(self.a.get(f"/api/v1/jobs/{job.pk}/").status_code, 404)
            self.assertEqual(self.a.get("/api/v1/jobs/").data["count"], 1)
            self.assertIsNone(self.session(self.a).data["user"])

    def test_session_requires_sandbox_binding(self):
        demo = self.role(self.a, "employer")
        self.assertTrue(demo["demo_expires_at"])
        session = SessionStore(self.a.session.session_key)
        del session["jobboard_demo"]
        session.save()
        self.assertIsNone(self.session(self.a).data["user"])
