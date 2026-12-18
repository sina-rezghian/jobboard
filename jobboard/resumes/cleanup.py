"""Reclaim obsolete private uploads after their last database reference is gone."""

import logging
from pathlib import PurePosixPath
from uuid import UUID

from django.db import transaction
from django.db.models.signals import post_delete
from django.dispatch import receiver

from accounts.models import JobSeekerProfile
from jobs.models import JobApplication
from .models import Resume

logger = logging.getLogger(__name__)


def reclaim_private_file(field, using):
    path = PurePosixPath(field.name or '')
    # Cleanup only files written by private_resume_name. Leave legacy fixture
    # paths and generated sample documents alone.
    if path.parent != PurePosixPath('resumes'):
        return
    try:
        private_id = UUID(path.stem)
    except ValueError:
        return
    if private_id.hex != path.stem:
        return

    def reclaim():
        references = (
            Resume.objects.using(using).filter(file=field.name),
            JobApplication.objects.using(using).filter(resume=field.name),
            JobSeekerProfile.objects.using(using).filter(resume=field.name),
        )
        if any(queryset.exists() for queryset in references):
            return
        try:
            field.storage.delete(field.name)
        except (OSError, ValueError):
            logger.exception('Could not remove private resume %s', field.name)

    transaction.on_commit(reclaim, using=using, robust=True)


@receiver(post_delete, sender=Resume)
def reclaim_deleted_resume(sender, instance, using, **kwargs):
    reclaim_private_file(instance.file, using)


@receiver(post_delete, sender=JobApplication)
@receiver(post_delete, sender=JobSeekerProfile)
def reclaim_deleted_application_or_profile(sender, instance, using, **kwargs):
    reclaim_private_file(instance.resume, using)
