from django.conf import settings
from django.contrib.auth import logout
from django.core.exceptions import RequestDataTooBig
from django.db import transaction
from django.http import Http404, JsonResponse
from django.utils import timezone
from django.utils.cache import add_never_cache_headers, patch_vary_headers

from accounts.models import DemoSandbox

from .sandbox import DEMO_SESSION_KEY

SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})
DEMO_AUTH_ROUTES = frozenset({
    "/api/v1/auth/session/", "/api/v1/auth/demo/", "/api/v1/auth/reset-demo/",
    "/api/v1/auth/logout/", "/api/v1/auth/profile/",
})
PUBLIC_DEMO_MUTATIONS = frozenset({
    "/api/v1/auth/demo/", "/api/v1/auth/reset-demo/", "/api/v1/auth/logout/",
})
DEMO_BODY_LIMIT = 16 * 1024


class DemoBoundary:
    """Bind the sandbox to the authenticated session and serialize its writes."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path == "/api/v1/health/":
            return self.get_response(request)
        if settings.DEMO_MODE:
            if not request.path.startswith("/api/v1/"):
                raise Http404
            if request.path.startswith("/api/v1/auth/") and request.path not in DEMO_AUTH_ROUTES:
                return self.error("Use a fictional demo account here.", 403)
            if request.method not in SAFE_METHODS:
                if request.content_type not in ("application/json", ""):
                    return self.error("Use fictional data and sample documents in the public demo.", 415)
                try:
                    if len(request.body) > DEMO_BODY_LIMIT:
                        return self.error("Demo requests are limited to 16 KB.", 413)
                except RequestDataTooBig:
                    return self.error("Demo requests are limited to 16 KB.", 413)
                with transaction.atomic():
                    return self.demo_response(request, lock=True)
            return self.demo_response(request)
        if getattr(request.user, "demo_sandbox_id", None):
            logout(request)
        if request.path.startswith("/api/v1/"):
            response = self.get_response(request)
            add_never_cache_headers(response)
            return response
        return self.get_response(request)

    def demo_response(self, request, lock=False):
        user = request.user
        sandbox_id = getattr(user, "demo_sandbox_id", None)
        request.demo_sandbox = None
        if sandbox_id and request.session.get(DEMO_SESSION_KEY) == str(sandbox_id):
            active = DemoSandbox.objects.filter(pk=sandbox_id, expires_at__gt=timezone.now())
            if lock:
                active = active.select_for_update()
            request.demo_sandbox = active.first()
        if user.is_authenticated and request.demo_sandbox is None:
            logout(request)

        if lock and request.demo_sandbox is None and request.path not in PUBLIC_DEMO_MUTATIONS:
            return self.error("Start a demo session to make changes.", 403)
        response = self.get_response(request)
        if request.path.startswith("/api/v1/"):
            add_never_cache_headers(response)
            patch_vary_headers(response, ("Cookie",))
        return response

    @staticmethod
    def error(detail, status):
        response = JsonResponse({"detail": detail}, status=status)
        add_never_cache_headers(response)
        return response
