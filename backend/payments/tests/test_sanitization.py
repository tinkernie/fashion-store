import pytest
from django.conf import settings

from orders.models import Order
from orders.tests.factories import OrderFactory
from payments.gateways.zarinpal import ZarinpalGateway
from payments.models import Payment
from payments.services import PaymentService
from payments.tests.factories import PaymentFactory
from payments.sanitization import sanitize_gateway_payload


def test_sanitize_masks_full_card_pan():
    payload = {
        "card_pan": "5022291234567890",
        "token": "secret-token",
        "nested": {"card_number": "6037991234567890", "ref_id": 123},
    }
    cleaned = sanitize_gateway_payload(payload)
    assert cleaned["card_pan"] == "****7890"
    assert cleaned["token"] == "[REDACTED]"
    assert cleaned["nested"]["card_number"] == "****7890"
    assert cleaned["nested"]["ref_id"] == 123


@pytest.mark.django_db
class TestGatewayCardScrubbing:
    def test_verify_callback_does_not_store_full_pan(self, monkeypatch, settings):
        settings.ZARINPAL_MERCHANT_ID = "11111111-2222-4333-8444-555555555555"
        settings.ZARINPAL_SANDBOX = True

        class R:
            status_code = 200

            def raise_for_status(self):
                pass

            def json(self):
                return {
                    "data": {
                        "code": 100,
                        "ref_id": 555,
                        "card_pan": "5022291234567890",
                        "fee": 100,
                    },
                    "errors": [],
                }

        monkeypatch.setattr(
            "payments.gateways.zarinpal.requests.post", lambda *a, **kw: R()
        )
        payment = PaymentFactory(
            authority="S0000000000000000000000000000PAN",
            status=Payment.Status.PENDING,
            amount="25000",
        )
        result = ZarinpalGateway().verify_callback(
            {"Authority": payment.authority, "Status": "OK"}
        )
        assert "5022291234567890" not in str(result["raw_response"])
        assert result["raw_response"]["verify"]["card_pan"] == "****7890"

    def test_service_sanitizes_callback_data_before_save(self, monkeypatch):
        payment = PaymentFactory(
            gateway="zarinpal",
            authority="S0000000000000000000000000000CB",
            status=Payment.Status.PENDING,
        )
        monkeypatch.setattr(
            "payments.gateways.zarinpal.ZarinpalGateway.verify_callback",
            lambda self, data: {
                "authority": payment.authority,
                "gateway_reference": "ref-pan",
                "status": Payment.Status.SUCCEEDED,
                "raw_response": {
                    "verify": {"code": 100, "card_pan": "5022291234567890"}
                },
            },
        )
        PaymentService().verify_callback(
            "zarinpal",
            {"Authority": payment.authority, "Status": "OK", "card_pan": "5022291234567890"},
        )
        payment.refresh_from_db()
        assert "5022291234567890" not in str(payment.raw_response)
        assert "5022291234567890" not in str(payment.callback_data)
