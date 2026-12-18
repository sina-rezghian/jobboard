from django import forms
from django.contrib.auth import get_user_model
from django.contrib.auth.forms import AuthenticationForm
from django.contrib.auth.password_validation import validate_password

from .models import EmployerProfile, JobSeekerProfile

User = get_user_model()


class RegistrationForm(forms.ModelForm):
    def clean_username(self):
        value = self.cleaned_data['username']
        User._meta.get_field('username').run_validators(value)
        if User.objects.filter(username__iexact=value).exists():
            raise forms.ValidationError('This username is already registered.')
        return value

    def clean_email(self):
        value = self.cleaned_data['email'].lower()
        if User.objects.filter(email__iexact=value).exists():
            raise forms.ValidationError('This email is already registered.')
        return value

    def clean(self):
        data = super().clean()
        if data.get('password'):
            validate_password(data['password'], User(username=data.get('username', ''), email=data.get('email', '')))
        return data


class EmployerRegistrationForm(RegistrationForm):
    username = forms.CharField(max_length=100)
    email = forms.EmailField()
    password = forms.CharField(widget=forms.PasswordInput)

    class Meta:
        model = EmployerProfile
        fields = ["company_name", "company_description", "phone", "website"]


class JobSeekerRegistrationForm(RegistrationForm):
    username = forms.CharField(max_length=100)
    email = forms.EmailField()
    password = forms.CharField(widget=forms.PasswordInput)

    class Meta:
        model = JobSeekerProfile
        fields = ["full_name", "education", "skills", "phone", "resume"]


class LoginForm(AuthenticationForm):
    username = forms.CharField()
    password = forms.CharField(widget=forms.PasswordInput)
