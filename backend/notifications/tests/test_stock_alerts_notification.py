import pytest
from unittest.mock import MagicMock

from common.tests.factories import UserFactory
from inventory.models import Inventory
from inventory.tests.factories import InventoryFactory
from notifications.models import BackInStockAlert, Notification
from notifications.services import NotificationService
from notifications.tasks import notify_stock_alerts
from variants.tests.factories import VariantFactory


@pytest.mark.django_db
class TestStockAlertNotifications:
    def test_get_notifications_includes_context_json_and_unread_state(self):
        user = UserFactory(email="ctx@example.com", phone_number="09120001122")
        Notification.objects.create(
            user=user,
            type="back_in_stock",
            subject="دورس سه نخ دوباره موجود شد",
            body="دورس سه نخ هم‌اکنون موجود است.",
            is_read=False,
            context_json={
                "product_id": "11111111-1111-1111-1111-111111111111",
                "product_slug": "three-thread-sweatshirt",
            },
        )

        data = NotificationService().get_notifications(user)
        assert data["unread_count"] == 1
        assert len(data["notifications"]) == 1
        item = data["notifications"][0]
        assert item["is_read"] is False
        assert item["context_json"]["product_slug"] == "three-thread-sweatshirt"
        assert item["context_json"]["product_id"] == "11111111-1111-1111-1111-111111111111"

    def test_notify_stock_alerts_stores_product_slug_and_leaves_unread(self, monkeypatch):
        mock_send_sms = MagicMock()
        monkeypatch.setattr("notifications.tasks.send_sms", mock_send_sms)

        user = UserFactory(email="restock@example.com", phone_number="09120003344")
        variant = VariantFactory()
        InventoryFactory(
            variant=variant,
            available_quantity=5,
            reserved_quantity=0,
            status=Inventory.Status.IN_STOCK,
        )
        alert = BackInStockAlert.objects.create(user=user, variant=variant)

        notify_stock_alerts(str(variant.id))

        notif = Notification.objects.get(user=user, type="back_in_stock")
        assert notif.is_read is False
        assert notif.context_json["product_id"] == str(variant.product.id)
        assert notif.context_json["product_slug"] == variant.product.slug
        assert notif.context_json["variant_id"] == str(variant.id)
        mock_send_sms.delay.assert_called_once()
        alert.refresh_from_db()
        assert alert.last_notified_at is not None
