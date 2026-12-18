from django.urls import include, path
from rest_framework.routers import DefaultRouter
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.permissions import AllowAny
from .health import health
from .views import AuthViewSet, JobViewSet, VacancyViewSet, ResumeViewSet, ApplicationViewSet, SavedViewSet, AlertViewSet, NotificationViewSet, DashboardViewSet

router = DefaultRouter()
router.register('auth', AuthViewSet, basename='auth')
router.register('jobs', JobViewSet, basename='api-jobs')
router.register('vacancies', VacancyViewSet, basename='vacancies')
router.register('resumes', ResumeViewSet, basename='api-resumes')
router.register('applications', ApplicationViewSet, basename='api-applications')
router.register('saved', SavedViewSet, basename='api-saved')
router.register('alerts', AlertViewSet, basename='api-alerts')
router.register('notifications', NotificationViewSet, basename='api-notifications')
router.register('dashboard', DashboardViewSet, basename='api-dashboard')

urlpatterns = [
    path('health/', health, name='api-health'),
    path('schema/', SpectacularAPIView.as_view(permission_classes=[AllowAny]), name='api-schema'),
    path('docs/', SpectacularSwaggerView.as_view(url_name='api-schema', permission_classes=[AllowAny]), name='api-docs'),
    path('', include(router.urls)),
]
