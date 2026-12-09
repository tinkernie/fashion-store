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

import secrets

from django.conf import settings
from rest_framework.throttling import AnonRateThrottle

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


class SSRSafeAnonRateThrottle(AnonRateThrottle):
    """``AnonRateThrottle`` that exempts direct loopback safe reads (SSR)."""

    def allow_request(self, request, view):
        if request.method in SAFE_METHODS and is_direct_loopback_request(request):
            secret = getattr(settings, "INTERNAL_SSR_SECRET", "") or ""
            if not secret:
                return True
            provided = request.headers.get(SSR_SECRET_HEADER) or ""
            if secrets.compare_digest(provided, secret):
                return True
        return super().allow_request(request, view)


class CatalogReadAnonRateThrottle(SSRSafeAnonRateThrottle):
    """Higher anonymous limit for public catalog reads.

    Used by products/categories/collections/search, which are hit on every
    storefront page view and by SSR; auth, cart, checkout, order and payment
    endpoints keep the stricter ``anon`` scope.
    """

    scope = "catalog_read"
