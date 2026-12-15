import pytest
from rest_framework.test import APIClient

from common.feature_flags import (
    clear_feature_flag_cache,
    is_feature_enabled,
    set_feature_flag,
)
from common.models import AuditLog
from common.tests.factories import UserFactory
from core.circuit_breaker import CircuitBreaker, CircuitBreakerOpen


@pytest.mark.django_db
class TestFeatureFlags:
    def test_db_and_cache_backed_flag(self):
        key = "test-phase4-flag"
        clear_feature_flag_cache(key)
        assert is_feature_enabled(key, default=False) is False
        set_feature_flag(key, True)
        assert is_feature_enabled(key) is True
        set_feature_flag(key, False)
        assert is_feature_enabled(key) is False


@pytest.mark.django_db
class TestAdminAuditTrail:
    def test_admin_update_creates_audit_log(self):
        admin = UserFactory(is_staff=True, is_superuser=True)
        target = UserFactory(first_name="Before")
        client = APIClient()
        client.force_authenticate(user=admin)
        resp = client.patch(
            f"/api/admin/users/{target.id}/",
            {"first_name": "After"},
            format="json",
        )
        assert resp.status_code == 200
        log = AuditLog.objects.filter(
            model_name="common.user", object_id=str(target.id), action="update"
        ).first()
        assert log is not None
        assert log.actor_id == admin.id
        assert "first_name" in log.changes


class TestCircuitBreaker:
    def test_opens_after_threshold_and_resets(self):
        breaker = CircuitBreaker("phase4-test", failure_threshold=2, recovery_seconds=30)
        breaker.reset()

        def fail():
            raise RuntimeError("provider down")

        with pytest.raises(RuntimeError):
            breaker.call(fail)
        with pytest.raises(RuntimeError):
            breaker.call(fail)
        with pytest.raises(CircuitBreakerOpen):
            breaker.call(lambda: "ok")
        breaker.reset()
        assert breaker.call(lambda: "ok") == "ok"
