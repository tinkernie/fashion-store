"""Unauthenticated liveness/readiness probes (excluded from DRF auth and throttles)."""

from django.core.cache import cache
from django.db import connection
from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET


@require_GET
@never_cache
def liveness(request):
    return JsonResponse({"status": "ok"}, status=200)


@require_GET
@never_cache
def readiness(request):
    checks = {"database": False, "cache": False}
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            checks["database"] = cursor.fetchone()[0] == 1
    except Exception:
        checks["database"] = False
    try:
        cache.set("health:ready", "ok", 5)
        checks["cache"] = cache.get("health:ready") == "ok"
    except Exception:
        checks["cache"] = False
    healthy = all(checks.values())
    return JsonResponse(
        {"status": "ready" if healthy else "not_ready", "checks": checks},
        status=200 if healthy else 503,
    )
