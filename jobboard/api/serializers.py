from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from accounts.models import EmployerProfile, JobSeekerProfile, Notification
from jobs.models import Job, JobType, ExperienceLevel, JobApplication, JobApplicationEvent, JobAlert, JobAlertMatch, ApplicationNote
from resumes.models import Resume
from jobs.constants import UK_CITIES

User = get_user_model()


class EmployerSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmployerProfile
        fields = ['company_name', 'company_description', 'phone', 'website']


class CandidateSerializer(serializers.ModelSerializer):
    class Meta:
        model = JobSeekerProfile
        fields = ['full_name', 'education', 'skills', 'phone']


class AccountSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'role', 'is_email_verified']
        read_only_fields = fields


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, max_length=128, trim_whitespace=False)


class RegistrationSerializer(LoginSerializer):
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=User.Role.choices)
    name = serializers.CharField(max_length=100)

    def validate(self, attrs):
        user = User(username=attrs['username'], email=attrs['email'], role=attrs['role'])
        try:
            User._meta.get_field('username').run_validators(user.username)
            validate_password(attrs['password'], user)
        except DjangoValidationError as error:
            raise serializers.ValidationError({'password': error.messages})
        if User.objects.filter(username__iexact=user.username).exists():
            raise serializers.ValidationError({'username': 'This username is already registered.'})
        if User.objects.filter(email__iexact=user.email).exists():
            raise serializers.ValidationError({'email': 'This email is already registered.'})
        return attrs

    @transaction.atomic
    def create(self, data):
        name = data.pop('name')
        data['email'] = data['email'].lower()
        user = User.objects.create_user(**data, is_active=False)
        if user.role == User.Role.EMPLOYER:
            EmployerProfile.objects.create(user=user, company_name=name)
        else:
            JobSeekerProfile.objects.create(user=user, full_name=name)
        return user


class JobSerializer(serializers.ModelSerializer):
    company = serializers.CharField(source='employer.company_name', read_only=True)
    company_description = serializers.CharField(source='employer.company_description', read_only=True)
    company_website = serializers.CharField(source='employer.website', read_only=True)
    is_saved = serializers.BooleanField(read_only=True, default=False)
    application_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Job
        fields = ['id', 'company', 'company_description', 'company_website', 'title', 'description', 'location', 'job_type', 'experience_level', 'cover_letter_required', 'min_salary', 'max_salary', 'benefits', 'required_skills', 'created_at', 'is_published', 'is_saved', 'application_count']
        read_only_fields = ['id', 'created_at']

    def validate_location(self, value):
        if value not in UK_CITIES:
            raise serializers.ValidationError('Choose a UK city or Remote.')
        return value

    def validate(self, attrs):
        return validate_salary(attrs, self.instance)


def validate_salary(attrs, instance=None):
    low = attrs.get('min_salary', getattr(instance, 'min_salary', None))
    high = attrs.get('max_salary', getattr(instance, 'max_salary', None))
    if low is not None and high is not None and low > high:
        raise serializers.ValidationError({'max_salary': 'Maximum salary must be at least the minimum salary.'})
    return attrs


class JobSearchSerializer(serializers.Serializer):
    q = serializers.CharField(required=False, max_length=200, allow_blank=True)
    company = serializers.CharField(required=False, max_length=100, allow_blank=True)
    location = serializers.CharField(required=False, max_length=100, allow_blank=True)
    skills = serializers.CharField(required=False, max_length=200, allow_blank=True)
    job_type = serializers.ChoiceField(choices=JobType.choices, required=False, allow_blank=True)
    experience_level = serializers.ChoiceField(choices=ExperienceLevel.choices, required=False, allow_blank=True)
    cover_letter_required = serializers.BooleanField(required=False)
    min_salary = serializers.IntegerField(min_value=0, required=False)
    max_salary = serializers.IntegerField(min_value=0, required=False)
    sort = serializers.ChoiceField(choices=['newest', 'salary_high', 'salary_low'], default='newest')

    def validate(self, attrs):
        return validate_salary(attrs)


class ResumeSerializer(serializers.ModelSerializer):
    file = serializers.FileField(write_only=True, validators=Resume._meta.get_field('file').validators)

    class Meta:
        model = Resume
        fields = ['id', 'file', 'title', 'education', 'skills', 'created_at']
        read_only_fields = ['id', 'created_at']


class EventSerializer(serializers.ModelSerializer):
    class Meta:
        model = JobApplicationEvent
        fields = ['id', 'status', 'note', 'created_at']


class NoteSerializer(serializers.ModelSerializer):
    content = serializers.CharField(max_length=4000)

    class Meta:
        model = ApplicationNote
        fields = ['id', 'content', 'created_at']
        read_only_fields = ['id', 'created_at']


class ApplicationSerializer(serializers.ModelSerializer):
    job = JobSerializer(read_only=True)
    candidate = serializers.CharField(source='jobseeker.full_name', read_only=True)
    candidate_skills = serializers.CharField(source='jobseeker.skills', read_only=True)
    candidate_education = serializers.CharField(source='jobseeker.education', read_only=True)
    events = serializers.SerializerMethodField()
    notes = serializers.SerializerMethodField()

    class Meta:
        model = JobApplication
        fields = ['id', 'job', 'candidate', 'candidate_skills', 'candidate_education', 'status', 'cover_letter', 'note', 'submitted_at', 'interview_date', 'interview_time', 'events', 'notes']
        read_only_fields = fields

    def get_events(self, instance):
        events = instance.events.all()
        return EventSerializer([event for event in events if event.status != 'note'], many=True).data

    def get_notes(self, instance):
        request = self.context.get('request')
        if request and request.user.role == User.Role.EMPLOYER:
            return NoteSerializer(instance.notes.all(), many=True).data
        return []


class ApplySerializer(serializers.Serializer):
    job_id = serializers.IntegerField(min_value=1)
    cover_letter = serializers.CharField(max_length=10000, required=False, allow_blank=True)
    note = serializers.CharField(max_length=4000, required=False, allow_blank=True)


class StatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=JobApplication.STATUS_CHOICES)
    interview_date = serializers.DateField(required=False, allow_null=True)
    interview_time = serializers.TimeField(required=False, allow_null=True)

    def validate(self, attrs):
        from django.utils import timezone
        if attrs['status'] == 'interview':
            if not attrs.get('interview_date') or not attrs.get('interview_time'):
                raise serializers.ValidationError('Provide an interview date and time.')
            if attrs['interview_date'] < timezone.localdate():
                raise serializers.ValidationError('Interview date must be today or later.')
        return attrs


class SavedSerializer(serializers.Serializer):
    job_id = serializers.IntegerField(min_value=1)


class AlertSerializer(serializers.ModelSerializer):
    class Meta:
        model = JobAlert
        fields = ['id', 'keywords', 'min_salary', 'max_salary', 'skills', 'location', 'is_enabled', 'created_at']
        read_only_fields = ['id', 'created_at']

    def validate(self, attrs):
        return validate_salary(attrs, self.instance)


class MatchSerializer(serializers.ModelSerializer):
    job = JobSerializer(read_only=True)

    class Meta:
        model = JobAlertMatch
        fields = ['id', 'job', 'is_seen', 'created_at']
        read_only_fields = fields


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ['id', 'title', 'message', 'url', 'is_read', 'created_at']
        read_only_fields = fields
