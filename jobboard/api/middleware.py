from django.conf import settings
from django.http import JsonResponse, Http404


class DemoBoundary:
    """The public portfolio runs against synthetic, read-only data only."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if settings.DEMO_MODE:
            if not request.path.startswith('/api/v1/'):
                raise Http404
            if request.method not in ('GET', 'HEAD', 'OPTIONS') and request.path not in (
                '/api/v1/auth/demo/', '/api/v1/auth/logout/',
            ):
                return JsonResponse({'detail': 'The public demo is read-only. Run locally to make changes.'}, status=403)
        return self.get_response(request)
