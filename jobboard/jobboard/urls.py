from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from accounts import views as accounts_views
from jobs import views as job_views

urlpatterns = [
    path('api/v1/', include('api.urls')),
    path('admin/', admin.site.urls),
    path('', job_views.home_public, name='home'),   # landing page
    path('accounts/', include('accounts.urls')),
    path('jobs/', include('jobs.urls')),
    path('resumes/', include('resumes.urls')),
]

