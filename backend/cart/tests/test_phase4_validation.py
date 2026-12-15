import uuid

import pytest
from rest_framework.test import APIClient


@pytest.mark.django_db
class TestGuestCartSessionKeyValidation:
    def test_malformed_session_key_returns_400(self):
        client = APIClient()
        resp = client.get("/api/cart/", HTTP_X_CART_SESSION_KEY="not-a-uuid")
        assert resp.status_code == 400

    def test_non_v4_uuid_is_rejected(self):
        client = APIClient()
        value = str(uuid.uuid1())
        resp = client.get("/api/cart/", HTTP_X_CART_SESSION_KEY=value)
        assert resp.status_code == 400

    def test_valid_uuid4_is_accepted(self):
        client = APIClient()
        value = str(uuid.uuid4())
        resp = client.get("/api/cart/", HTTP_X_CART_SESSION_KEY=value)
        assert resp.status_code == 200
        assert resp.data["session_key"] == value
