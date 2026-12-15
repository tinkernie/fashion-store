import json
import logging
from unittest.mock import patch

from django.db import connection
from django.test import override_settings
from rest_framework.test import APIRequestFactory

from core.logging import JSONFormatter
from core.middleware import RequestIDFilter
from core.throttling import (
    FailClosedScopedRateThrottle,
    SSRSafeAnonRateThrottle,
)
from core.views_health import liveness, readiness


def test_liveness_returns_200(db):
    request = APIRequestFactory().get("/health/")
    response = liveness(request)
    assert response.status_code == 200
    assert json.loads(response.content)["status"] == "ok"


def test_readiness_checks_database_and_cache(db):
    request = APIRequestFactory().get("/ready/")
    response = readiness(request)
    assert response.status_code == 200
    assert json.loads(response.content)["checks"] == {
        "database": True,
        "cache": True,
    }


def test_readiness_returns_503_when_database_fails(db):
    request = APIRequestFactory().get("/ready/")
    with patch("core.views_health.connection.cursor", side_effect=Exception("db down")):
        response = readiness(request)
    assert response.status_code == 503
    assert json.loads(response.content)["checks"]["database"] is False


def test_json_formatter_includes_request_id():
    from core.context import reset_request_id, set_request_id

    token = set_request_id("req-123")
    try:
        record = logging.LogRecord(
            "test", logging.INFO, __file__, 1, "hello", (), None
        )
        RequestIDFilter().filter(record)
        payload = json.loads(JSONFormatter().format(record))
        assert payload["request_id"] == "req-123"
        assert payload["msg"] == "hello"
    finally:
        reset_request_id(token)


class _BrokenCache:
    def get(self, *args, **kwargs):
        raise ConnectionError("redis down")

    def set(self, *args, **kwargs):
        raise ConnectionError("redis down")

    def delete(self, *args, **kwargs):
        raise ConnectionError("redis down")


def test_anon_throttle_fails_closed_when_cache_raises():
    throttle = SSRSafeAnonRateThrottle()
    throttle.cache = _BrokenCache()
    request = APIRequestFactory().get("/api/products/x/", REMOTE_ADDR="203.0.113.10")
    assert throttle.allow_request(request, None) is False


def test_scoped_throttle_fails_closed_when_cache_raises():
    throttle = FailClosedScopedRateThrottle()
    throttle.cache = _BrokenCache()
    request = APIRequestFactory().post("/api/auth/login/", REMOTE_ADDR="203.0.113.10")
    view = type("V", (), {"throttle_scope": "auth"})()
    assert throttle.allow_request(request, view) is False
