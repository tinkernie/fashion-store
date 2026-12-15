import pytest
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APIClient

from common.tests.factories import UserFactory


@pytest.mark.django_db
class TestPaymentCallbackMinimalResponse:
    def test_unknown_gateway_is_rejected(self):
        client = APIClient()
        resp = client.post("/api/payments/callbacks/unknown/", {}, format="json")
        assert resp.status_code == 400

    def test_get_callback_reads_query_params_and_returns_minimal_payload(self, monkeypatch):
        captured = {}

        def fake_verify(self, gateway, data):
            captured["gateway"] = gateway
            captured["data"] = data
            return {"payment": {"status": "succeeded", "gateway_reference": "ref-1", "amount": "1000"}}

        monkeypatch.setattr("payments.views.PaymentService.verify_callback", fake_verify)
        cache.clear()
        client = APIClient()
        resp = client.get(
            "/api/payments/callbacks/zarinpal/",
            {"Authority": "A0000000000000000000000000000001", "Status": "OK"},
        )
        assert resp.status_code == 200
        assert captured["gateway"] == "zarinpal"
        assert captured["data"]["Authority"] == "A0000000000000000000000000000001"
        assert captured["data"]["Status"] == "OK"
        assert set(resp.json().keys()) == {"message", "status", "gateway_reference"}
        assert resp.json()["status"] == "succeeded"

    @override_settings(PAYMENT_CALLBACK_AUTHORITY_RATE=2)
    def test_get_callback_rate_limits_per_authority(self, monkeypatch):
        monkeypatch.setattr(
            "payments.views.PaymentService.verify_callback",
            lambda self, gateway, data: {"payment": {"status": "pending", "gateway_reference": None}},
        )
        cache.clear()
        client = APIClient()
        url = "/api/payments/callbacks/zarinpal/"
        first = client.get(url, {"Authority": "A0000000000000000000000000000002", "Status": "OK"})
        second = client.get(url, {"Authority": "A0000000000000000000000000000002", "Status": "OK"})
        limited = client.get(url, {"Authority": "A0000000000000000000000000000002", "Status": "OK"})
        other = client.get(url, {"Authority": "A0000000000000000000000000000003", "Status": "OK"})
        assert first.status_code == 200
        assert second.status_code == 200
        assert limited.status_code == 429
        assert other.status_code == 200


@pytest.mark.django_db
class TestMediaUploadContentType:
    def test_invalid_content_type_returns_400(self):
        admin = UserFactory(is_staff=True, is_superuser=True)
        client = APIClient()
        client.force_authenticate(user=admin)
        resp = client.post(
            "/api/admin/media_libm/upload/",
            {"content_type": "no_such_model", "object_id": "x"},
        )
        assert resp.status_code == 400
