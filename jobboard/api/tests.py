from datetime import timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.files.storage import default_storage
from django.test import TestCase, override_settings
from django.utils import timezone
from django.db import IntegrityError, transaction
from rest_framework.test import APIClient
from accounts.models import User, EmployerProfile, JobSeekerProfile, Notification
from jobs.models import Job, JobApplication, JobApplicationEvent, JobAlertMatch, SavedJob
from resumes.models import Resume
from jobboard.sms_demo import send_sms_demo


class WorkflowTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.employer = User.objects.create_user(username='employer', email='employer@example.test', password='Strong-fixture-123!', role='employer')
        self.other = User.objects.create_user(username='other', email='other@example.test', password='Strong-fixture-123!', role='employer')
        self.candidate = User.objects.create_user(username='candidate', email='candidate@example.test', password='Strong-fixture-123!', role='jobseeker')
        self.other_candidate = User.objects.create_user(username='another', email='another@example.test', password='Strong-fixture-123!', role='jobseeker')
        self.employer_profile = EmployerProfile.objects.create(user=self.employer, company_name='Northstar Studio')
        EmployerProfile.objects.create(user=self.other, company_name='Other Studio')
        self.candidate_profile = JobSeekerProfile.objects.create(user=self.candidate, full_name='Avery Lee', skills='Python, Django')
        JobSeekerProfile.objects.create(user=self.other_candidate, full_name='Taylor West')
        self.job = Job.objects.create(employer=self.employer_profile, title='Python Engineer', description='Build Django services', location='London', min_salary=50000, max_salary=75000, required_skills='Python, Django')

    def test_missing_cover_letter_filter_includes_both_options(self):
        Job.objects.create(employer=self.employer_profile, title="Designer", location="London", cover_letter_required=True)
        url = self.endpoint("jobs")
        self.assertEqual(self.client.get(url).data["count"], 2)
        for choice in ("true", "false"):
            self.assertEqual(self.client.get(url, {"cover_letter_required": choice}).data["count"], 1)

    def endpoint(self, path):
        return f'/api/v1/{path}/'

    def login_as(self, user):
        self.client.force_authenticate(user)

    def upload(self):
        response = self.client.post(self.endpoint('resumes'), {'file': SimpleUploadedFile('test.pdf', b'%PDF-1.4\nexample', content_type='application/pdf'), 'title': 'Test CV'}, format='multipart')
        self.assertEqual(response.status_code, 201, response.data)
        file_name = Resume.objects.get(pk=response.data['id']).file.name
        self.addCleanup(default_storage.delete, file_name)
        return response.data['id']

    def test_auth_csrf_and_registration_verification(self):
        csrf_client = APIClient(enforce_csrf_checks=True)
        response = csrf_client.post(self.endpoint('auth/login'), {'username': self.candidate.username, 'password': 'Strong-fixture-123!'}, format='json')
        self.assertEqual(response.status_code, 403)
        token = csrf_client.get(self.endpoint('auth/session')).data['csrf_token']
        response = csrf_client.post(self.endpoint('auth/login'), {'username': self.candidate.username, 'password': 'Strong-fixture-123!'}, format='json', HTTP_X_CSRFTOKEN=token)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['user']['role'], 'jobseeker')
        response = self.client.post(self.endpoint('auth/register'), {'username': 'fresh', 'email': 'fresh@example.test', 'password': 'Strong-fixture-839!', 'role': 'jobseeker', 'name': 'New Candidate'}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertFalse(User.objects.get(username='fresh').is_active)
        from urllib.parse import parse_qs, urlparse
        query = parse_qs(urlparse(mail.outbox[-1].body.split()[-1]).query)
        response = self.client.post(self.endpoint('auth/verify'), {key: value[0] for key, value in query.items()}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(User.objects.get(username='fresh').is_active)

    def test_combined_job_facets(self):
        Job.objects.create(employer=self.employer_profile, title="Designer", location="London", job_type="contract", experience_level="lead")
        url = self.endpoint("jobs")
        choices = {"job_type": ["contract", "full_time"]}
        self.assertEqual(self.client.get(url, choices).data["count"], 2)
        self.assertEqual(self.client.get(url, {**choices, "experience_level": "lead"}).data["count"], 1)
        self.assertEqual(self.client.get(url, {"job_type": "invalid"}).status_code, 400)

    def test_search_filter_and_publish(self):
        self.assertEqual(self.client.get(self.endpoint('jobs'), {'q': 'Django', 'min_salary': 60000}).data['count'], 1)
        self.assertEqual(self.client.get(self.endpoint('jobs'), {'min_salary': 100000}).data['count'], 0)
        self.login_as(self.other)
        self.assertEqual(self.client.patch(self.endpoint(f'vacancies/{self.job.pk}'), {'is_published':False}, format='json').status_code, 404)
        self.login_as(self.employer)
        self.assertEqual(self.client.patch(self.endpoint(f'vacancies/{self.job.pk}'), {'is_published':False}, format='json').status_code, 200)
        self.assertEqual(self.client.get(self.endpoint('jobs')).data['count'], 0)
        response = self.client.post(self.endpoint('vacancies'), {'title':'Platform engineer', 'description':'Build secure services', 'location':'London', 'min_salary':70000, 'max_salary':60000}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_full_application_lifecycle_and_permissions(self):
        self.login_as(self.candidate)
        self.assertEqual(self.client.post(self.endpoint('applications'), {'job_id': self.job.pk}).status_code, 400)
        self.assertEqual(self.client.post(self.endpoint('resumes'), {'file':SimpleUploadedFile('invalid.html', b'<html>')}, format='multipart').status_code, 400)
        resume_id = self.upload()
        response = self.client.post(self.endpoint('applications'), {'job_id': self.job.pk, 'cover_letter':'Excited to join.'}, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        application_id = response.data['id']
        self.assertEqual(self.client.post(self.endpoint('applications'), {'job_id': self.job.pk}).status_code, 400)
        self.assertEqual(self.client.post(self.endpoint('saved'), {'job_id':self.job.pk}).status_code, 201)
        self.assertTrue(SavedJob.objects.filter(job=self.job, jobseeker=self.candidate_profile).exists())
        self.assertEqual(self.client.post(self.endpoint('alerts'), {'keywords':'Python', 'location':'London'}, format='json').status_code, 201)
        self.assertTrue(JobAlertMatch.objects.filter(alert__jobseeker=self.candidate_profile).exists())
        self.login_as(self.other_candidate)
        self.assertEqual(self.client.get(self.endpoint(f'resumes/{resume_id}/download')).status_code, 404)
        self.assertEqual(self.client.get(self.endpoint(f'applications/{application_id}')).status_code, 404)
        self.login_as(self.other)
        self.assertEqual(self.client.get(self.endpoint(f'applications/{application_id}/resume')).status_code, 404)
        self.login_as(self.employer)
        self.assertEqual(self.client.get(self.endpoint(f'applications/{application_id}/resume')).status_code, 200)
        self.assertEqual(self.client.post(self.endpoint(f'applications/{application_id}/notes'), {'content':'Internal review'}, format='json').status_code, 201)
        response = self.client.patch(self.endpoint(f'applications/{application_id}/status'), {'status':'interview', 'interview_date':str(timezone.localdate()+timedelta(days=2)), 'interview_time':'10:30'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['status'], 'interview')
        self.assertEqual(self.client.get(self.endpoint('dashboard')).data['metrics']['interview'], 1)
        self.assertTrue(Notification.objects.filter(user=self.candidate, title__contains='Interview').exists())
        self.login_as(self.candidate)
        response = self.client.get(self.endpoint(f'applications/{application_id}'))
        self.assertEqual(response.data['notes'], [])
        self.assertEqual(len(response.data['events']), 2)
        self.assertEqual(self.client.patch(self.endpoint(f'applications/{application_id}/status'), {'status':'rejected'}, format='json').status_code, 403)
        with self.assertRaises(IntegrityError), transaction.atomic():
            JobApplication.objects.create(job=self.job, jobseeker=self.candidate_profile, resume='resumes/test.pdf')

    def test_scoped_skills_and_recommendation_explanations(self):
        self.other_candidate.jobseekerprofile.skills = 'PrivateCandidateSkill'
        self.other_candidate.jobseekerprofile.save()
        Job.objects.create(
            employer=self.employer_profile, title='Draft', location='London',
            required_skills='PrivateDraftSkill', is_published=False,
        )
        self.login_as(self.candidate)
        self.assertIn('python', self.client.get(self.endpoint('jobs/skills'), {'q': 'py'}).data['results'])
        self.assertEqual(self.client.get(self.endpoint('jobs/skills'), {'q': 'private'}).data['results'], [])
        self.assertIn('django', self.client.get(
            self.endpoint(f'jobs/{self.job.pk}/application-skills')
        ).data['results'])
        recommendations = self.client.get(self.endpoint('jobs/recommended')).data
        self.assertIn('python', recommendations['matches'][str(self.job.pk)])

    def test_resume_metadata_selection_and_snapshot_retention(self):
        self.login_as(self.other_candidate)
        other_resume_id = self.upload()
        self.login_as(self.candidate)
        resume_id = self.upload()
        endpoint = self.endpoint(f'resumes/{resume_id}')
        self.assertEqual(self.client.patch(endpoint, {'title': 'Updated CV'}).data['title'], 'Updated CV')
        self.assertEqual(self.client.patch(self.endpoint(f'resumes/{other_resume_id}'), {'title': 'Denied'}).status_code, 404)
        payload = {'job_id': self.job.pk, 'resume_id': other_resume_id}
        self.assertEqual(self.client.post(self.endpoint('applications'), payload).status_code, 404)
        self.job.title = 'Engineer ' + 'x' * 240
        self.job.save(update_fields=['title'])
        response = self.client.post(self.endpoint('applications'), {**payload, 'resume_id': resume_id})
        self.assertEqual(response.status_code, 201, response.data)
        self.assertTrue(response.data['has_resume'])
        self.assertIsNone(response.data['candidate_email'])
        application = JobApplication.objects.get(pk=response.data['id'])
        file_name = application.resume.name
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.client.delete(endpoint).status_code, 204)
        self.assertTrue(default_storage.exists(file_name))
        self.login_as(self.employer)
        notification = self.client.get(self.endpoint('notifications')).data['results'][0]
        self.assertEqual(notification['url'], f'/employer?application={application.pk}&view=applicants')
        self.assertEqual(len(notification['title']), 200)
        self.assertEqual(
            self.client.get(self.endpoint(f'applications/{application.pk}')).data['candidate_email'],
            self.candidate.email,
        )
        with self.captureOnCommitCallbacks(execute=True):
            application.delete()
        self.assertFalse(default_storage.exists(file_name))

    @override_settings(DEBUG=True)
    def test_debug_sms_activation_and_scoped_outbox(self):
        self.candidate.is_active = False
        self.candidate.save(update_fields=['is_active'])
        with TemporaryDirectory() as directory, override_settings(SMS_DEMO_LOG=Path(directory) / 'sms.log'):
            self.assertEqual(self.client.post(
                self.endpoint('auth/sms-send'), {'username': self.candidate.username}
            ).status_code, 200)
            self.candidate.refresh_from_db()
            fields = {'username': self.candidate.username, 'code': self.candidate.sms_activation_code}
            response = self.client.post(self.endpoint('auth/sms-activate'), fields)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data['user']['id'], self.candidate.pk)
            self.assertEqual(self.client.post(self.endpoint('auth/sms-activate'), fields).status_code, 404)
            send_sms_demo('000', 'Fictional employer message', meta={
                'employer_user_id': self.employer.pk, 'kind': 'interview',
            })
            self.login_as(self.employer)
            url = self.endpoint('dashboard/sms-log')
            self.assertEqual(len(self.client.get(url, {'kind': 'interview'}).data['results']), 1)
            self.assertEqual(self.client.get(url, {'kind': 'rejected'}).data['results'], [])
            self.login_as(self.other)
            self.assertEqual(self.client.get(url).data['results'], [])

    @override_settings(DEMO_MODE=True)
    def test_demo_cannot_collect_data(self):
        self.login_as(self.candidate)
        self.assertEqual(self.client.patch(self.endpoint('auth/profile'), {'full_name':'Real applicant'}, format='json').status_code, 403)
        self.assertEqual(self.client.post(self.endpoint('applications'), {'job_id':self.job.pk}, format='json').status_code, 403)
        self.assertEqual(self.client.get('/accounts/register/jobseeker/').status_code, 404)
