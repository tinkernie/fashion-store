from unittest.mock import MagicMock, patch

import pytest
from celery.exceptions import Retry
from django.db.utils import OperationalError

from common.exceptions import BusinessException
from common.tests.factories import UserFactory
from inventory.models import Inventory
from inventory.tests.factories import InventoryFactory
from notifications.models import BackInStockAlert, Notification
from notifications.services import NotificationService, StockAlertService
from notifications.sms_ir import SmsIrError, send_bulk, send_verify
from notifications.tasks import (
    notify_stock_alerts,
    send_otp_sms,
    send_sms,
    send_template_sms,
)
from products.tests.factories import ProductFactory
from users.services import UserService
from variants.tests.factories import VariantFactory


@pytest.mark.django_db
class TestBackInStockAlertModelAndService:
    def test_str_does_not_raise_attribute_error(self):
        user = UserFactory(phone_number="09120004455")
        variant = VariantFactory()
        alert = BackInStockAlert.objects.create(user=user, variant=variant)
        rendered = str(alert)
        assert user.phone_number in rendered
        assert variant.sku in rendered

    def test_add_alert_requires_phone_number(self):
        user = UserFactory(phone_number=None)
        variant = VariantFactory()
        with pytest.raises(BusinessException, match="phone number"):
            StockAlertService().add_alert(user, str(variant.id))

    def test_add_alert_rejects_unpublished_product(self):
        user = UserFactory(phone_number="09120004466")
        product = ProductFactory(status="draft")
        variant = VariantFactory(product=product)
        with pytest.raises(BusinessException, match="not available"):
            StockAlertService().add_alert(user, str(variant.id))

    def test_add_alert_rejects_placeholder_variant(self):
        user = UserFactory(phone_number="09120004477")
        variant = VariantFactory(sku="TEST-PLACEHOLDER-DEFAULT")
        with pytest.raises(BusinessException, match="not available"):
            StockAlertService().add_alert(user, str(variant.id))

    def test_send_notification_reports_accurate_sms_sent_flag(self, settings):
        settings.SMS_ENABLED = True
        settings.SMS_IR_API_KEY = "test-key"
        user = UserFactory(phone_number="09120004488")
        res_no_sms = NotificationService().send_notification(
            user, "generic", {"user_name": "Ali"}, send_sms_flag=False
        )
        assert res_no_sms["sms_sent"] is False

        settings.SMS_ENABLED = False
        res_mocked = NotificationService().send_notification(
            user, "generic", {"user_name": "Ali"}, send_sms_flag=True
        )
        assert res_mocked["sms_sent"] is False


class TestSmsIrClientErrors:
    def _mock_response(self, status_code, content=b"{}", json_data=None, text=""):
        resp = MagicMock()
        resp.status_code = status_code
        resp.content = content
        resp.text = text
        if isinstance(json_data, Exception):
            resp.json.side_effect = json_data
        else:
            resp.json.return_value = json_data if json_data is not None else {}
        return resp

    def test_401_is_non_retryable(self):
        with patch("notifications.sms_ir._post", return_value=self._mock_response(401, json_data={"status": 0, "message": "Unauthorized"})):
            with pytest.raises(SmsIrError) as exc:
                send_verify("09120001111", 875605, [{"name": "Code", "value": "12345"}])
        assert exc.value.retryable is False
        assert exc.value.status_code == 401

    def test_429_and_500_are_retryable(self):
        for code in (429, 500, 503):
            with patch("notifications.sms_ir._post", return_value=self._mock_response(code, json_data={"status": 0})):
                with pytest.raises(SmsIrError) as exc:
                    send_bulk("300021152280", "hello", ["09120001111"])
            assert exc.value.retryable is True
            assert exc.value.status_code == code

    def test_invalid_json_does_not_leak_value_error(self):
        with patch("notifications.sms_ir._post", return_value=self._mock_response(502, content=b"<html>err</html>", json_data=ValueError("bad json"), text="<html>err</html>")):
            with pytest.raises(SmsIrError) as exc:
                send_bulk("300021152280", "hello", ["09120001111"])
        assert exc.value.retryable is True
        assert exc.value.status_code == 502

    def test_http_200_with_provider_error_is_non_retryable(self):
        with patch("notifications.sms_ir._post", return_value=self._mock_response(200, json_data={"status": 102, "message": "credit"})):
            with pytest.raises(SmsIrError) as exc:
                send_verify("09120001111", 875605, [{"name": "Code", "value": "12345"}])
        assert exc.value.retryable is False
        assert exc.value.provider_status == 102


@pytest.mark.django_db
class TestSmsTasksReliability:
    def test_notify_stock_alerts_clean_bulk_text_and_full_url(self, settings, monkeypatch):
        settings.SMS_IR_TEMPLATE_BACK_IN_STOCK = 0
        settings.FRONTEND_URL = "https://maviposh.com"
        mock_send_sms = MagicMock()
        monkeypatch.setattr("notifications.tasks.send_sms", mock_send_sms)

        user = UserFactory(phone_number="09120005511")
        product = ProductFactory(status="published", title="شلوار")
        variant = VariantFactory(product=product)
        InventoryFactory(
            variant=variant,
            available_quantity=3,
            reserved_quantity=0,
            status=Inventory.Status.IN_STOCK,
        )
        BackInStockAlert.objects.create(user=user, variant=variant)

        notify_stock_alerts(str(variant.id))

        mock_send_sms.delay.assert_called_once()
        phone, message, _nid = mock_send_sms.delay.call_args.args
        assert phone == "09120005511"
        assert "()" not in message
        assert f"https://maviposh.com/products/{product.slug}" in message

    def test_notify_stock_alerts_uses_verify_template_when_configured(self, settings, monkeypatch):
        settings.SMS_IR_TEMPLATE_BACK_IN_STOCK = 777888
        settings.SMS_IR_BACK_IN_STOCK_PRODUCT_PARAM = "PRODUCT"
        settings.SMS_IR_BACK_IN_STOCK_URL_PARAM = "URL"
        settings.FRONTEND_URL = "https://maviposh.com"
        mock_template_sms = MagicMock()
        mock_send_sms = MagicMock()
        monkeypatch.setattr("notifications.tasks.send_template_sms", mock_template_sms)
        monkeypatch.setattr("notifications.tasks.send_sms", mock_send_sms)

        user = UserFactory(phone_number="09120005522")
        product = ProductFactory(status="published", title="کت خز")
        variant = VariantFactory(product=product)
        InventoryFactory(
            variant=variant,
            available_quantity=2,
            reserved_quantity=0,
            status=Inventory.Status.IN_STOCK,
        )
        BackInStockAlert.objects.create(user=user, variant=variant)

        notify_stock_alerts(str(variant.id))

        mock_send_sms.delay.assert_not_called()
        mock_template_sms.delay.assert_called_once()
        phone, template_id, params, nid = mock_template_sms.delay.call_args.args
        assert phone == "09120005522"
        assert template_id == 777888
        param_map = {p["name"]: p["value"] for p in params}
        assert param_map["PRODUCT"] == "کت خز"
        assert param_map["URL"] == f"maviposh.com/products/{product.slug}"
        assert nid

    def test_notify_stock_alerts_reraises_operational_error(self, monkeypatch):
        monkeypatch.setattr(
            "inventory.models.Inventory.objects.select_for_update",
            MagicMock(side_effect=OperationalError("db reset")),
        )
        with pytest.raises((OperationalError, Retry)):
            notify_stock_alerts.apply(args=["00000000-0000-0000-0000-000000000000"], throw=True)

    def test_send_sms_records_message_id_and_success(self, settings, monkeypatch):
        settings.SMS_ENABLED = True
        settings.SMS_IR_API_KEY = "test-key"
        user = UserFactory(phone_number="09120005533")
        notif = Notification.objects.create(user=user, type="back_in_stock", subject="s", body="b")

        monkeypatch.setattr(
            "notifications.sms_ir.send_bulk",
            lambda *_a, **_kw: {"packId": 1, "messageIds": [912345678]},
        )
        send_sms.run("09120005533", "test message", str(notif.id))

        notif.refresh_from_db()
        assert notif.context_json["sms_sent"] is True
        assert notif.context_json["sms_status"] == "sent"
        assert notif.context_json["sms_message_id"] == 912345678

    def test_send_sms_retries_line_number_containing_115_when_retryable(self, settings, monkeypatch):
        settings.SMS_ENABLED = True
        settings.SMS_IR_API_KEY = "test-key"
        user = UserFactory(phone_number="09120005544")
        notif = Notification.objects.create(user=user, type="back_in_stock", subject="s", body="b")

        err = SmsIrError(
            "sms.ir bulk failed 503 on line 300021152280",
            status_code=503,
            retryable=True,
        )
        monkeypatch.setattr("notifications.sms_ir.send_bulk", MagicMock(side_effect=err))
        with patch.object(send_sms, "retry", side_effect=Retry("retrying")) as mock_retry:
            with pytest.raises(Retry):
                send_sms.run("09120005544", "test message", str(notif.id))
        mock_retry.assert_called_once()

    def test_send_sms_does_not_retry_non_retryable_4xx_and_records_failure(self, settings, monkeypatch):
        settings.SMS_ENABLED = True
        settings.SMS_IR_API_KEY = "test-key"
        user = UserFactory(phone_number="09120005555")
        notif = Notification.objects.create(user=user, type="back_in_stock", subject="s", body="b")

        err = SmsIrError("sms.ir bulk failed 401: bad key", status_code=401, retryable=False)
        monkeypatch.setattr("notifications.sms_ir.send_bulk", MagicMock(side_effect=err))
        with patch.object(send_sms, "retry") as mock_retry:
            send_sms.run("09120005555", "test message", str(notif.id))
        mock_retry.assert_not_called()

        notif.refresh_from_db()
        assert notif.context_json["sms_sent"] is False
        assert notif.context_json["sms_status"] == "failed"
        assert "401" in notif.context_json["sms_error"]

    def test_send_sms_does_not_retry_when_post_send_db_update_fails(self, settings, monkeypatch):
        settings.SMS_ENABLED = True
        settings.SMS_IR_API_KEY = "test-key"
        mock_bulk = MagicMock(return_value={"messageIds": [123]})
        monkeypatch.setattr("notifications.sms_ir.send_bulk", mock_bulk)
        monkeypatch.setattr(
            "notifications.models.Notification.objects.select_for_update",
            MagicMock(side_effect=OperationalError("db blip")),
        )
        send_sms.run("09120005566", "hello", "11111111-1111-1111-1111-111111111111")
        mock_bulk.assert_called_once()

    def test_send_template_sms_and_otp_do_not_retry_4xx(self, settings, monkeypatch):
        settings.SMS_ENABLED = True
        settings.SMS_IR_API_KEY = "test-key"
        err = SmsIrError("sms.ir verify failed 400: bad param", status_code=400, retryable=False)
        monkeypatch.setattr("notifications.sms_ir.send_verify", MagicMock(side_effect=err))

        with patch.object(send_template_sms, "retry") as mock_tpl_retry:
            send_template_sms.run("09120005577", 321934, [{"name": "ORDERID", "value": "1"}])
        mock_tpl_retry.assert_not_called()

        with patch.object(send_otp_sms, "retry") as mock_otp_retry:
            send_otp_sms.run("09120005577", "12345", "signup")
        mock_otp_retry.assert_not_called()


@pytest.mark.django_db
class TestPhoneChangeOtpRateLimits:
    def test_change_phone_enforces_cooldown_and_hourly_cap(self, settings):
        from django.core.cache import caches

        settings.CACHES = {
            "default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "sms-test-default"},
            "throttle": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "sms-test-throttle"},
        }
        caches["default"].clear()
        settings.OTP_RESEND_SECONDS = 120
        user = UserFactory(phone_number="09120006600")
        target = "09120006699"

        with patch("notifications.tasks.send_otp_sms.delay"):
            UserService().change_phone_request(user, target)
            with pytest.raises(BusinessException) as cooldown_err:
                UserService().change_phone_request(user, target)
            assert cooldown_err.value.status_code == 429
            assert cooldown_err.value.code == "otp_cooldown"

            caches["default"].set(f"otp:hour:{target}:phone_change", 5, 3600)
            with pytest.raises(BusinessException) as cap_err:
                UserService().change_phone_request(user, target)
            assert cap_err.value.status_code == 429
            assert cap_err.value.code == "otp_rate_limited"
