# core/middleware.py
import logging
import uuid

from .context import (
    get_request_id,
    reset_current_request,
    reset_request_id,
    set_current_request,
    set_request_id,
)

logger = logging.getLogger("audit")
access_logger = logging.getLogger("access")


class RequestIDFilter(logging.Filter):
    """Attach the active request/task correlation id to every log record."""

    def filter(self, record):
        record.request_id = get_request_id()
        return True


class AuditLogMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.request_id = request_id
        request_token = set_request_id(request_id)
        current_token = set_current_request(request)
        try:
            response = self.get_response(request)
            response["X-Request-ID"] = request_id
            # Access log JSON (safe, no PII email in access log for GDPR)
            try:
                user_id = str(request.user.id) if hasattr(request, "user") and request.user.is_authenticated else "-"
            except Exception:
                user_id = "-"
            access_logger.info(
                '{"request_id":"%s","user_id":"%s","method":"%s","path":"%s","status":%d,"ip":"%s"}',
                request_id,
                user_id,
                request.method,
                request.path,
                response.status_code,
                request.META.get("REMOTE_ADDR", "-"),
            )
            if hasattr(request, "user") and request.user.is_authenticated:
                try:
                    logger.info(
                        "request_id=%s user=%s method=%s path=%s status=%d",
                        request_id,
                        getattr(request.user, "phone_number", str(request.user.id)),
                        request.method,
                        request.path,
                        response.status_code,
                    )
                except Exception:
                    pass
            return response
        finally:
            reset_current_request(current_token)
            reset_request_id(request_token)


class SecurityHeadersMiddleware:
    """Attach CSP and Permissions-Policy headers to every response."""

    CSP = (
        "default-src 'self'; "
        "img-src 'self' data: https:; "
        "style-src 'self' 'unsafe-inline'; "
        "script-src 'self' 'unsafe-inline'; "
        "frame-ancestors 'none'; "
        "base-uri 'self'; "
        "form-action 'self'"
    )
    PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=(), payment=()"

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        response.setdefault("Content-Security-Policy", self.CSP)
        response.setdefault("Permissions-Policy", self.PERMISSIONS_POLICY)
        return response


class RequestIDMiddleware:
    """Alias for AuditLogMiddleware request_id propagation (kept for explicit ordering)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.request_id = request_id
        request_token = set_request_id(request_id)
        current_token = set_current_request(request)
        try:
            response = self.get_response(request)
            response["X-Request-ID"] = request_id
            return response
        finally:
            reset_current_request(current_token)
            reset_request_id(request_token)
