from io import BytesIO
from pathlib import Path
from uuid import uuid4
from django.conf import settings
from django.core.exceptions import ValidationError
from django.http import FileResponse, Http404

from .sample_pdf import SAMPLE_RESUME_NAME, sample_resume_pdf


def validate_resume(file):
    if file.size > 4 * 1024 * 1024 or file.size == 0:
        raise ValidationError('Resume must be between 1 byte and 4 MB.')
    extension = Path(file.name).suffix.lower()
    prefix = file.read(5)
    file.seek(0)
    if extension != '.pdf' or prefix != b'%PDF-':
        raise ValidationError('Upload a PDF resume.')


def private_resume_name(instance, filename):
    return f'resumes/{uuid4().hex}{Path(filename).suffix.lower()}'


def download_resume(file):
    if not file:
        raise Http404
    try:
        content = BytesIO(sample_resume_pdf()) if settings.DEMO_MODE and file.name == SAMPLE_RESUME_NAME else file.open("rb")
        response = FileResponse(content, as_attachment=True, filename=f"resume{Path(file.name).suffix}", content_type="application/octet-stream")
    except (FileNotFoundError, OSError):
        raise Http404
    response['Cache-Control'] = 'private, no-store'
    return response
