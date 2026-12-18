from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, login, logout, update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.db.models import Count, Exists, OuterRef, F
from django.middleware.csrf import get_token
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.views.decorators.csrf import csrf_protect
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from drf_spectacular.utils import extend_schema, extend_schema_view, OpenApiTypes
from accounts.models import EmployerProfile, JobSeekerProfile, Notification
from jobs.models import Job, JobApplication, JobApplicationEvent, SavedJob, JobAlert, JobAlertMatch, ApplicationNote
from jobs.utils import process_job_alerts_for_job, process_alert_matches_for_alert, send_application_status_notification
from jobs.views import recommend_for_profile, _last_7_days_application_series
from resumes.models import Resume
from resumes.validation import download_resume
from .serializers import (
    AccountSerializer, LoginSerializer, RegistrationSerializer, EmployerSerializer, CandidateSerializer,
    JobSerializer, JobSearchSerializer, ResumeSerializer, ApplicationSerializer, ApplySerializer,
    StatusSerializer, NoteSerializer, SavedSerializer, AlertSerializer, MatchSerializer, NotificationSerializer,
)

User = get_user_model()


def profile_for(user, role):
    if not user.is_authenticated or user.role != role:
        raise PermissionDenied('This action is unavailable for your account role.')
    if role not in User.Role.values:
        raise PermissionDenied('Your account does not have a recruitment profile.')
    model = EmployerProfile if role == User.Role.EMPLOYER else JobSeekerProfile
    return get_object_or_404(model, user=user)


def account_data(request):
    data = {'user': None, 'profile': None, 'demo_mode': settings.DEMO_MODE}
    if request.user.is_authenticated:
        data['user'] = AccountSerializer(request.user).data
        if request.user.role == User.Role.EMPLOYER:
            data['profile'] = EmployerSerializer(profile_for(request.user, User.Role.EMPLOYER)).data
        elif request.user.role == User.Role.JOBSEEKER:
            data['profile'] = CandidateSerializer(profile_for(request.user, User.Role.JOBSEEKER)).data
    return data


@method_decorator(csrf_protect, name='dispatch')
class AuthViewSet(viewsets.ViewSet):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth'
    serializer_class = AccountSerializer

    @extend_schema(responses=OpenApiTypes.OBJECT)
    @action(detail=False, methods=['get'], throttle_classes=[])
    def session(self, request):
        return Response({**account_data(request), 'csrf_token': get_token(request)})

    @extend_schema(request=LoginSerializer, responses=OpenApiTypes.OBJECT)
    @action(detail=False, methods=['post'])
    def login(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(request, **serializer.validated_data)
        if not user:
            raise ValidationError({'detail': 'Invalid credentials or account awaiting verification.'})
        login(request, user)
        return Response({**account_data(request), 'csrf_token': get_token(request)})

    @extend_schema(request=RegistrationSerializer, responses=OpenApiTypes.OBJECT)
    @action(detail=False, methods=['post'])
    def register(self, request):
        serializer = RegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                user = serializer.save()
                uid = urlsafe_base64_encode(force_bytes(user.pk))
                token = default_token_generator.make_token(user)
                base = getattr(settings, 'FRONTEND_URL', 'http://localhost:3000').rstrip('/')
                send_mail('Verify your JobBoard account', f'Open {base}/verify?uid={uid}&token={token}', settings.DEFAULT_FROM_EMAIL, [user.email])
        except IntegrityError:
            raise ValidationError({'detail': 'Username or email is already registered.'})
        return Response({'detail': 'Check your email to verify your account.'}, status=201)

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT)
    @action(detail=False, methods=['post'])
    def verify(self, request):
        try:
            user = User.objects.get(pk=urlsafe_base64_decode(str(request.data.get('uid', ''))).decode())
        except (User.DoesNotExist, ValueError, TypeError, UnicodeDecodeError, DjangoValidationError):
            raise ValidationError({'detail': 'Verification link is invalid or expired.'})
        if not default_token_generator.check_token(user, str(request.data.get('token', ''))):
            raise ValidationError({'detail': 'Verification link is invalid or expired.'})
        user.is_active = True
        user.is_email_verified = True
        user.save(update_fields=['is_active', 'is_email_verified'])
        return Response({'detail': 'Account verified. You can now sign in.'})

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT)
    @action(detail=False, methods=['post'])
    def demo(self, request):
        if not settings.DEMO_MODE:
            raise PermissionDenied('Demo access is disabled.')
        role = request.data.get('role')
        names = {User.Role.EMPLOYER: settings.DEMO_EMPLOYER_USERNAME, User.Role.JOBSEEKER: settings.DEMO_CANDIDATE_USERNAME}
        if role not in names:
            raise ValidationError({'role': 'Choose candidate or employer.'})
        user = get_object_or_404(User, username=names[role], role=role, is_active=True, is_staff=False, is_superuser=False, is_email_verified=True)
        login(request, user)
        return Response({**account_data(request), 'csrf_token': get_token(request)})

    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    @action(detail=False, methods=['post'])
    def logout(self, request):
        logout(request)
        return Response({'detail': 'Signed out.', 'csrf_token': get_token(request)})

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT)
    @action(detail=False, methods=['patch'], permission_classes=[IsAuthenticated])
    def profile(self, request):
        role = request.user.role
        instance = profile_for(request.user, role)
        serializer_class = EmployerSerializer if role == User.Role.EMPLOYER else CandidateSerializer
        serializer = serializer_class(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(account_data(request))

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT)
    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def password(self, request):
        if not request.user.check_password(str(request.data.get('current_password', ''))):
            raise ValidationError({'current_password': 'Current password is incorrect.'})
        password = str(request.data.get('new_password', ''))
        if len(password) > 128:
            raise ValidationError({'new_password': 'Maximum password length is 128 characters.'})
        try:
            validate_password(password, request.user)
        except DjangoValidationError as error:
            raise ValidationError({'new_password': error.messages})
        request.user.set_password(password)
        request.user.save(update_fields=['password'])
        update_session_auth_hash(request, request.user)
        return Response({'detail': 'Password updated.'})


def public_jobs(user):
    queryset = Job.objects.filter(is_published=True).select_related('employer')
    if user.is_authenticated and user.role == User.Role.JOBSEEKER:
        queryset = queryset.annotate(is_saved=Exists(SavedJob.objects.filter(job_id=OuterRef('pk'), jobseeker__user=user)))
    return queryset


@extend_schema_view(list=extend_schema(parameters=[JobSearchSerializer]))
class JobViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = JobSerializer
    permission_classes = [AllowAny]
    queryset = Job.objects.none()

    def get_queryset(self):
        queryset = public_jobs(self.request.user)
        if self.action != 'list':
            return queryset
        # A QueryDict makes DRF infer False for omitted HTML checkboxes.
        params = self.request.query_params.dict()
        facets = ('job_type', 'experience_level')
        for field in facets:
            params[field] = [v for v in self.request.query_params.getlist(field) if v]
        filters = JobSearchSerializer(data=params)
        filters.is_valid(raise_exception=True)
        values = dict(filters.validated_data)
        location = values.pop('location', '')
        sort = values.pop('sort')
        for field in facets:
            choices = values.pop(field, None)
            if choices:
                queryset = queryset.filter(**{f'{field}__in': choices})
        queryset = queryset.search(**values)
        if location:
            queryset = queryset.filter(location__icontains=location)
        ordering = {'newest': ['-created_at', '-id'], 'salary_high': [F('max_salary').desc(nulls_last=True), '-id'], 'salary_low': [F('min_salary').asc(nulls_last=True), '-id']}
        return queryset.order_by(*ordering[sort])

    @extend_schema(responses=OpenApiTypes.OBJECT)
    @action(detail=False, methods=['get'])
    def summary(self, request):
        jobs = public_jobs(request.user)
        return Response({'jobs': jobs.count(), 'companies': jobs.values('employer').distinct().count(), 'featured': JobSerializer(jobs.order_by('-created_at')[:6], many=True).data})

    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def recommended(self, request):
        seeker = profile_for(request.user, User.Role.JOBSEEKER)
        recommendations, fallback = recommend_for_profile(seeker)
        return Response({'results': JobSerializer([item['job'] for item in recommendations], many=True).data, 'fallback': fallback})


class VacancyViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    serializer_class = JobSerializer
    queryset = Job.objects.none()

    def get_queryset(self):
        employer = profile_for(self.request.user, User.Role.EMPLOYER)
        return Job.objects.filter(employer=employer).select_related('employer').annotate(application_count=Count('applications')).order_by('-created_at', '-id')

    @transaction.atomic
    def perform_create(self, serializer):
        job = serializer.save(employer=profile_for(self.request.user, User.Role.EMPLOYER))
        if job.is_published:
            process_job_alerts_for_job(job)

    @transaction.atomic
    def perform_update(self, serializer):
        published = serializer.instance.is_published
        job = serializer.save()
        if job.is_published and not published:
            process_job_alerts_for_job(job)


class ResumeViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    serializer_class = ResumeSerializer
    queryset = Resume.objects.none()

    def get_queryset(self):
        return Resume.objects.filter(jobseeker=profile_for(self.request.user, User.Role.JOBSEEKER)).order_by('-created_at', '-id')

    @transaction.atomic
    def perform_create(self, serializer):
        seeker = profile_for(self.request.user, User.Role.JOBSEEKER)
        JobSeekerProfile.objects.select_for_update().get(pk=seeker.pk)
        # The existing workflow uses the latest uploaded resume. Application snapshots remain intact.
        serializer.save(jobseeker=seeker)
        Resume.objects.filter(jobseeker=seeker).exclude(pk=serializer.instance.pk).delete()

    @extend_schema(responses=OpenApiTypes.BINARY)
    @action(detail=True, methods=['get'])
    def download(self, request, pk=None):
        return download_resume(self.get_object().file)


class ApplicationViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = ApplicationSerializer
    queryset = JobApplication.objects.none()

    def get_queryset(self):
        user = self.request.user
        if user.role == User.Role.EMPLOYER:
            queryset = JobApplication.objects.filter(job__employer=profile_for(user, User.Role.EMPLOYER))
        else:
            queryset = JobApplication.objects.filter(jobseeker=profile_for(user, User.Role.JOBSEEKER))
        if self.action == 'list':
            if self.request.query_params.get('status'):
                queryset = queryset.filter(status=self.request.query_params['status'])
            if self.request.query_params.get('job'):
                try:
                    queryset = queryset.filter(job_id=int(self.request.query_params['job']))
                except ValueError:
                    raise ValidationError({'job': 'Enter a job ID.'})
            if self.request.query_params.get('q'):
                from django.db.models import Q
                q = self.request.query_params['q'][:200]
                queryset = queryset.filter(Q(job__title__icontains=q) | Q(jobseeker__full_name__icontains=q))
        return queryset.select_related('job__employer', 'jobseeker').prefetch_related('events', 'notes').order_by('-submitted_at', '-id')

    @extend_schema(request=ApplySerializer, responses={201: ApplicationSerializer})
    @transaction.atomic
    def create(self, request):
        seeker = profile_for(request.user, User.Role.JOBSEEKER)
        serializer = ApplySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        form = serializer.validated_data
        job = get_object_or_404(Job.objects.select_for_update(), pk=form['job_id'], is_published=True)
        if job.cover_letter_required and not form.get('cover_letter'):
            raise ValidationError({'cover_letter': 'A cover letter is required for this role.'})
        latest = Resume.objects.filter(jobseeker=seeker).order_by('-created_at').first()
        if not latest:
            raise ValidationError({'detail': 'Upload your resume before applying.'})
        if JobApplication.objects.filter(job=job, jobseeker=seeker).exists():
            raise ValidationError({'detail': 'You have already applied for this role.'})
        application = JobApplication.objects.create(job=job, jobseeker=seeker, resume=latest.file, cover_letter=form.get('cover_letter', ''), note=form.get('note', ''))
        JobApplicationEvent.objects.create(application=application, status='submitted', note='Application submitted')
        Notification.objects.create(user=job.employer.user, title=f'New application for {job.title}', message=f'Candidate: {seeker.full_name}', url=f'/dashboard/applications/{application.pk}')
        return Response(ApplicationSerializer(application, context=self.get_serializer_context()).data, status=201)

    @extend_schema(request=StatusSerializer, responses=ApplicationSerializer)
    @action(detail=True, methods=['patch'], url_path='status')
    @transaction.atomic
    def change_status(self, request, pk=None):
        employer = profile_for(request.user, User.Role.EMPLOYER)
        application = get_object_or_404(JobApplication.objects.select_for_update().filter(job__employer=employer), pk=pk)
        serializer = StatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        next_status = values['status']
        date = values.get('interview_date') if next_status == 'interview' else None
        time = values.get('interview_time') if next_status == 'interview' else None
        if (application.status, application.interview_date, application.interview_time) != (next_status, date, time):
            application.status = next_status
            application.interview_date = date
            application.interview_time = time
            application.save(update_fields=['status', 'interview_date', 'interview_time'])
            note = f'Interview scheduled: {date} {time}' if next_status == 'interview' else f'Application {next_status}'
            JobApplicationEvent.objects.create(application=application, status=next_status, note=note)
            if next_status in ('interview', 'rejected'):
                send_application_status_notification(application, kind=next_status)
            else:
                Notification.objects.create(user=application.jobseeker.user, title=f'Application updated for {application.job.title}', message='Your application returned to submitted.', url=f'/dashboard/applications/{application.pk}')
        return Response(ApplicationSerializer(application, context=self.get_serializer_context()).data)

    @extend_schema(request=NoteSerializer, responses=NoteSerializer)
    @action(detail=True, methods=['post'], url_path='notes')
    def add_note(self, request, pk=None):
        employer = profile_for(request.user, User.Role.EMPLOYER)
        application = self.get_object()
        serializer = NoteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(application=application, employer=employer)
        return Response(serializer.data, status=201)

    @extend_schema(responses=OpenApiTypes.BINARY)
    @action(detail=True, methods=['get'])
    def resume(self, request, pk=None):
        return download_resume(self.get_object().resume)


class SavedViewSet(viewsets.GenericViewSet):
    serializer_class = JobSerializer
    queryset = Job.objects.none()

    def get_queryset(self):
        seeker = profile_for(self.request.user, User.Role.JOBSEEKER)
        return public_jobs(self.request.user).filter(saved_by__jobseeker=seeker).order_by('-saved_by__created_at', '-id')

    def list(self, request):
        page = self.paginate_queryset(self.get_queryset())
        return self.get_paginated_response(self.get_serializer(page, many=True).data)

    @extend_schema(request=SavedSerializer, responses=OpenApiTypes.OBJECT)
    def create(self, request):
        seeker = profile_for(request.user, User.Role.JOBSEEKER)
        serializer = SavedSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        job = get_object_or_404(Job, pk=serializer.validated_data['job_id'], is_published=True)
        SavedJob.objects.get_or_create(job=job, jobseeker=seeker)
        return Response({'is_saved': True}, status=201)

    def destroy(self, request, pk=None):
        seeker = profile_for(request.user, User.Role.JOBSEEKER)
        SavedJob.objects.filter(job_id=pk, jobseeker=seeker).delete()
        return Response(status=204)


class AlertViewSet(viewsets.ModelViewSet):
    serializer_class = AlertSerializer
    queryset = JobAlert.objects.none()

    def get_queryset(self):
        return JobAlert.objects.filter(jobseeker=profile_for(self.request.user, User.Role.JOBSEEKER)).order_by('-created_at', '-id')

    def perform_create(self, serializer):
        alert = serializer.save(jobseeker=profile_for(self.request.user, User.Role.JOBSEEKER))
        process_alert_matches_for_alert(alert)

    def perform_update(self, serializer):
        alert = serializer.save()
        process_alert_matches_for_alert(alert)

    @extend_schema(responses=MatchSerializer(many=True))
    @action(detail=False, methods=['get'])
    def matches(self, request):
        seeker = profile_for(request.user, User.Role.JOBSEEKER)
        queryset = JobAlertMatch.objects.filter(alert__jobseeker=seeker, job__is_published=True).select_related('job__employer').order_by('-created_at', '-id')
        page = self.paginate_queryset(queryset)
        return self.get_paginated_response(MatchSerializer(page, many=True).data)

    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    @action(detail=False, methods=['post'], url_path='read-matches')
    def read_matches(self, request):
        JobAlertMatch.objects.filter(alert__jobseeker=profile_for(request.user, User.Role.JOBSEEKER)).update(is_seen=True)
        return Response({'detail': 'Matches marked as read.'})


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer
    queryset = Notification.objects.none()

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user).order_by('-created_at', '-id')

    @extend_schema(request=None, responses=NotificationSerializer)
    @action(detail=True, methods=['post'])
    def read(self, request, pk=None):
        item = self.get_object()
        item.is_read = True
        item.save(update_fields=['is_read'])
        return Response(self.get_serializer(item).data)

    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    @action(detail=False, methods=['post'], url_path='read-all')
    def read_all(self, request):
        self.get_queryset().filter(is_read=False).update(is_read=True)
        return Response({'detail': 'Notifications marked as read.'})


class DashboardViewSet(viewsets.ViewSet):
    serializer_class = ApplicationSerializer

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def list(self, request):
        user = request.user
        if user.role == User.Role.EMPLOYER:
            employer = profile_for(user, User.Role.EMPLOYER)
            applications = JobApplication.objects.filter(job__employer=employer)
            metrics = {'jobs': Job.objects.filter(employer=employer, is_published=True).count()}
            saved, recommended = [], []
        else:
            seeker = profile_for(user, User.Role.JOBSEEKER)
            applications = JobApplication.objects.filter(jobseeker=seeker)
            saved_query = public_jobs(user).filter(saved_by__jobseeker=seeker)
            metrics = {'saved': saved_query.count(), 'matches': JobAlertMatch.objects.filter(alert__jobseeker=seeker, is_seen=False).count()}
            saved = JobSerializer(saved_query.order_by('-saved_by__created_at')[:3], many=True).data
            recommendations, _ = recommend_for_profile(seeker)
            recommended = JobSerializer([item['job'] for item in recommendations[:3]], many=True).data
        counts = {row['status']: row['count'] for row in applications.values('status').annotate(count=Count('id'))}
        metrics.update({'applications': sum(counts.values()), **{key: counts.get(key, 0) for key, _ in JobApplication.STATUS_CHOICES}, 'unread': Notification.objects.filter(user=user, is_read=False).count()})
        recent = applications.select_related('job__employer', 'jobseeker').prefetch_related('events', 'notes').order_by('-submitted_at')[:6]
        return Response({'metrics': metrics, 'weekly': _last_7_days_application_series(applications), 'recent': ApplicationSerializer(recent, many=True, context={'request': request}).data, 'saved': saved, 'recommended': recommended})
