from django.urls import path
from . import views

urlpatterns = [
    path("download/<int:resume_id>/", views.resume_download, name="resume_download"),
    path("application/<int:application_id>/download/", views.application_resume_download, name="application_resume_download"),
    path('upload/', views.upload_resume, name='upload_resume'),
    path('list/', views.resume_list, name='resume_list'),
]
