"""Throttles that keep Next.js server-side rendering out of the rate limiter.

Next.js renders storefront pages on the server and calls the API over loopback
(``INTERNAL_API_URL=http://127.0.0.1:8000``). Every SSR render therefore shares
one source address with all other renders, so a plain per-IP anonymous throttle
429s the storefront under load even though no external visitor misbehaved.

Direct loopback safe reads are exempt. Everything else keeps the normal
``AnonRateThrottle`` behaviour:

* writes (POST/PUT/PATCH/DELETE) are always throttled, even from loopback;
* traffic carrying ``X-Forwarded-For`` is always throttled, because Nginx
  proxies external visitors from loopback and always appends that header.

When ``INTERNAL_SSR_SECRET`` is configured, loopback reads must additionally
present it in ``X-Internal-SSR-Secret`` to be exempt (defense in depth against
another local process abusing the bypass).
"""

import logging
import logging
import secrets

from django.conf import settings
from django.core.cache import caches
from rest_framework.throttling import (
    AnonRateThrottle,
    ScopedRateThrottle,
    UserRateThrottle,
)

logger = logging.getLogger(__name__)

SAFE_METHODS = ("GET", "HEAD", "OPTIONS")
LOOPBACK_ADDRESSES = ("127.0.0.1", "::1")
SSR_SECRET_HEADER = "X-Internal-SSR-Secret"


def is_direct_loopback_request(request):
    """True only when the request reached Django directly from this host.

    Nginx also connects over loopback, but it always forwards the original
    client address in ``X-Forwarded-For``; its presence marks the request as
    proxied external traffic.
    """
    if request.META.get("REMOTE_ADDR") not in LOOPBACK_ADDRESSES:
        return False
    return not request.META.get("HTTP_X_FORWARDED_FOR")


def is_ssr_exempt_request(request):
    """True for a direct loopback safe read that is allowed to skip throttling.

    When ``INTERNAL_SSR_SECRET`` is configured the request must also carry the
    matching ``X-Internal-SSR-Secret`` header.
    """
    if request.method not in SAFE_METHODS:
        return False
    if not is_direct_loopback_request(request):
        return False
    secret = getattr(settings, "INTERNAL_SSR_SECRET", "") or ""
    if not secret:
        return True
    provided = request.headers.get(SSR_SECRET_HEADER) or ""
    return secrets.compare_digest(provided, secret)


def get_throttle_cache():
    """Use the non-swallowing throttle cache alias when it is configured."""
    try:
        return caches[getattr(settings, "THROTTLE_CACHE_ALIAS", "throttle")]
    except Exception:
        return caches["default"]


class FailClosedThrottleMixin:
    """Deny requests when the throttle backend raises an error."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.cache = get_throttle_cache()

    def allow_request(self, request, view):
        try:
            return super().allow_request(request, view)
        except Exception:
            logger.exception("Throttle backend error; denying request")
            return False


class SSRSafeAnonRateThrottle(FailClosedThrottleMixin, AnonRateThrottle):
    """``AnonRateThrottle`` that exempts direct loopback safe reads (SSR)."""

    def allow_request(self, request, view):
        if is_ssr_exempt_request(request):
            return True
        return super().allow_request(request, view)


class SSRSafeUserRateThrottle(FailClosedThrottleMixin, UserRateThrottle):
    """``UserRateThrottle`` that never bills anonymous or SSR traffic.

    DRF's ``UserRateThrottle.get_cache_key`` falls back to the client IP for
    unauthenticated requests, so on public endpoints it silently applies the
    ``user`` rate (2,000/hour) to anonymous visitors on top of the ``anon``
    scope. Returning ``None`` here makes the throttle inert for anonymous
    requests: they stay governed solely by ``SSRSafeAnonRateThrottle`` /
    ``CatalogReadAnonRateThrottle`` (3,000/hour).

    SSR is exempt in ``allow_request`` as well, so a signed loopback read can
    never consume (or be blocked by) the ``user`` bucket.
    """

    def get_cache_key(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return None
        return super().get_cache_key(request, view)

    def allow_request(self, request, view):
        if is_ssr_exempt_request(request):
            return True
        if not (request.user and request.user.is_authenticated):
            return True
        return super().allow_request(request, view)


class CatalogReadAnonRateThrottle(SSRSafeAnonRateThrottle):
    """Higher anonymous limit for public catalog reads.

    Used by products/categories/collections/search, which are hit on every
    storefront page view and by SSR; auth, cart, checkout, order and payment
    endpoints keep the stricter ``anon`` scope.
    """

    scope = "catalog_read"


class FailClosedScopedRateThrottle(FailClosedThrottleMixin, ScopedRateThrottle):
    """Scoped throttle that fails closed when its cache backend is down."""
