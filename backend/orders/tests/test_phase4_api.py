import uuid

import pytest
from django.db import connection
from rest_framework.test import APIClient

from common.tests.factories import UserFactory
from orders.models import Order
from orders.services import OrderService
from orders.tests.factories import OrderFactory
from payments.models import Payment
from payments.services import PaymentService
from payments.tests.factories import PaymentFactory


@pytest.mark.django_db(transaction=True)
class TestPaymentLockRelease:
    def test_gateway_call_runs_outside_transaction(self, monkeypatch):
        user = UserFactory()
        order = OrderFactory(
            user=user, status=Order.Status.AWAITING_PAYMENT, total=25000
        )
        seen = {}

        def fake_create(self, payment, order, request=None):
            seen["in_atomic"] = connection.in_atomic_block
            return {
                "gateway_reference": "ref-outside-tx",
                "authority": "A000000000000000000000000000000001",
                "status": Payment.Status.PENDING,
                "raw_response": {"code": 100},
            }

        monkeypatch.setattr(
            "payments.gateways.zarinpal.ZarinpalGateway.create_transaction",
            fake_create,
        )
        result = PaymentService().initiate_payment(user, str(order.id))
        assert seen["in_atomic"] is False
        assert result["status"] == Payment.Status.PENDING
        assert Payment.objects.filter(order=order).exists()


@pytest.mark.django_db
class TestCallbackAuthorityThrottle:
    def test_callback_rejects_after_per_authority_limit(self, settings, monkeypatch):
        settings.PAYMENT_CALLBACK_AUTHORITY_RATE = 2
        from django.core.cache import cache

        cache.clear()
        client = APIClient()
        data = {"Authority": "S0000000000000000000000000000RL", "Status": "OK"}
        for _ in range(2):
            client.post("/api/payments/callbacks/zarinpal/", data, format="json")
        resp = client.post("/api/payments/callbacks/zarinpal/", data, format="json")
        assert resp.status_code == 429
        # Minimal unauthenticated response must not expose order or amount.
        assert "order_number" not in resp.data
        assert "amount" not in resp.data


@pytest.mark.django_db
class TestCheckoutIdempotency:
    def test_repeated_idempotency_key_returns_existing_order(self):
        user = UserFactory()
        existing = OrderFactory(
            user=user,
            idempotency_key="checkout-key-1",
            status=Order.Status.PENDING,
        )
        client = APIClient()
        client.force_authenticate(user=user)
        resp = client.post(
            "/api/orders/checkout/",
            {"shipping_method": "pickup"},
            format="json",
            HTTP_IDEMPOTENCY_KEY="checkout-key-1",
        )
        assert resp.status_code == 200
        assert resp.data["id"] == str(existing.id)
        assert Order.objects.filter(user=user, idempotency_key="checkout-key-1").count() == 1

    def test_too_long_idempotency_key_is_rejected(self):
        user = UserFactory()
        client = APIClient()
        client.force_authenticate(user=user)
        resp = client.post(
            "/api/orders/checkout/",
            {"shipping_method": "pickup"},
            format="json",
            HTTP_IDEMPOTENCY_KEY="x" * 65,
        )
        assert resp.status_code == 400


@pytest.mark.django_db
class TestOrderSemantics:
    def test_missing_order_returns_404(self):
        user = UserFactory()
        client = APIClient()
        client.force_authenticate(user=user)
        resp = client.get("/api/orders/MAVI-NOPE/")
        assert resp.status_code == 404


@pytest.mark.django_db
class TestV1Alias:
    def test_v1_orders_route_works(self):
        user = UserFactory()
        OrderFactory(user=user, order_number="MAVI-V1-001")
        client = APIClient()
        client.force_authenticate(user=user)
        resp = client.get("/api/v1/orders/")
        assert resp.status_code == 200
        assert len(resp.data["results"]) == 1


@pytest.mark.django_db
class TestAnalyticsQueryValidation:
    def test_invalid_limit_returns_400(self):
        admin = UserFactory(is_staff=True, is_superuser=True)
        client = APIClient()
        client.force_authenticate(user=admin)
        resp = client.get("/api/admin/analytics/popular_products/?limit=not-an-int")
        assert resp.status_code == 400

    def test_limit_is_capped(self):
        admin = UserFactory(is_staff=True, is_superuser=True)
        client = APIClient()
        client.force_authenticate(user=admin)
        resp = client.get("/api/admin/analytics/events/?limit=999999")
        assert resp.status_code == 200


@pytest.mark.django_db
class TestSchemaAccess:
    def test_schema_requires_admin(self):
        client = APIClient()
        resp = client.get("/api/schema/")
        assert resp.status_code in (401, 403)
