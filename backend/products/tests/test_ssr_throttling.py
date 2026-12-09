"""SSR-safe throttling: loopback reads bypass, everything else stays limited."""

import pytest
from django.core.cache import cache
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.test import APIClient, APIRequestFactory
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from core.throttling import CatalogReadAnonRateThrottle, SSRSafeAnonRateThrottle
from products.tests.factories import ProductFactory

RATE = 3


class _EchoCreateView(APIView):
    """Bare POST endpoint using the project's default throttle classes."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        return Response({"ok": True})


@pytest.fixture(autouse=True)
def fast_throttles(settings, monkeypatch):
    # Throttle history lives in the default cache; use locmem so tests never
    # depend on (or pollute) Redis, and keep rates tiny for fast assertions.
    settings.CACHES = {
        "default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}
    }
    settings.INTERNAL_SSR_SECRET = ""
    for scope in ("anon", "catalog_read"):
        monkeypatch.setitem(SimpleRateThrottle.THROTTLE_RATES, scope, f"{RATE}/hour")
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def product(db):
    return ProductFactory(title="SSR Coat", slug="ssr-coat")


def _product_url(product):
    return f"/api/products/{product.slug}/"


def test_throttle_settings_are_wired():
    from rest_framework.settings import api_settings

    assert SSRSafeAnonRateThrottle in api_settings.DEFAULT_THROTTLE_CLASSES
    assert api_settings.NUM_PROXIES == 1
    assert CatalogReadAnonRateThrottle.scope == "catalog_read"
    assert issubclass(CatalogReadAnonRateThrottle, SSRSafeAnonRateThrottle)


@pytest.mark.django_db
@pytest.mark.parametrize("remote_addr", ["127.0.0.1", "::1"])
def test_direct_loopback_ssr_reads_bypass_throttle(product, remote_addr):
    client = APIClient()
    for _ in range(RATE * 3):
        resp = client.get(_product_url(product), REMOTE_ADDR=remote_addr)
        assert resp.status_code == 200, resp.data


@pytest.mark.django_db
def test_loopback_reads_with_secret_configured(settings, product):
    settings.INTERNAL_SSR_SECRET = "ssr-secret"
    client = APIClient()
    url = _product_url(product)

    # Matching secret keeps bypassing well past the limit.
    for _ in range(RATE * 2):
        resp = client.get(
            url, REMOTE_ADDR="127.0.0.1", HTTP_X_INTERNAL_SSR_SECRET="ssr-secret"
        )
        assert resp.status_code == 200

    # Missing secret: normal anonymous throttling applies.
    cache.clear()
    for _ in range(RATE):
        assert client.get(url, REMOTE_ADDR="127.0.0.1").status_code == 200
    assert client.get(url, REMOTE_ADDR="127.0.0.1").status_code == 429

    # Wrong secret: same, throttled.
    cache.clear()
    for _ in range(RATE):
        resp = client.get(
            url, REMOTE_ADDR="127.0.0.1", HTTP_X_INTERNAL_SSR_SECRET="wrong"
        )
        assert resp.status_code == 200
    resp = client.get(url, REMOTE_ADDR="127.0.0.1", HTTP_X_INTERNAL_SSR_SECRET="wrong")
    assert resp.status_code == 429


@pytest.mark.django_db
def test_proxied_external_traffic_is_still_throttled(product):
    client = APIClient()
    url = _product_url(product)
    proxied = {"REMOTE_ADDR": "127.0.0.1", "HTTP_X_FORWARDED_FOR": "203.0.113.50"}

    for _ in range(RATE):
        assert client.get(url, **proxied).status_code == 200
    assert client.get(url, **proxied).status_code == 429


@pytest.mark.django_db
def test_loopback_without_forwarded_header_is_treated_as_ssr(product):
    """Absence of X-Forwarded-For is the SSR signal; presence is proxied."""
    client = APIClient()
    url = _product_url(product)
    proxied = {"REMOTE_ADDR": "127.0.0.1", "HTTP_X_FORWARDED_FOR": "203.0.113.50"}

    for _ in range(RATE):
        assert client.get(url, **proxied).status_code == 200
    assert client.get(url, **proxied).status_code == 429
    # The same client without XFF looks like SSR and is exempt — this is the
    # documented trust boundary: only the local SSR process can reach Django
    # without the proxy header.
    assert client.get(url, REMOTE_ADDR="127.0.0.1").status_code == 200


def test_loopback_write_methods_are_still_throttled():
    factory = APIRequestFactory()
    view = _EchoCreateView.as_view()

    for _ in range(RATE):
        resp = view(factory.post("/api/echo/", {}, format="json", REMOTE_ADDR="127.0.0.1"))
        assert resp.status_code == 200
    resp = view(factory.post("/api/echo/", {}, format="json", REMOTE_ADDR="127.0.0.1"))
    assert resp.status_code == 429
