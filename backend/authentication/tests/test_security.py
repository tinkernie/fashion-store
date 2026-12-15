import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from authentication.models import OtpCode
from authentication.repositories import OtpRepository
from authentication.services import AuthService
from common.exceptions import BusinessException
from common.tests.factories import UserFactory

PHONE = "09123456789"


@pytest.fixture(autouse=True)
def clear_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.mark.django_db
class TestOtpHashing:
    def test_repository_stores_random_salt_and_hmac_hash(self):
        first = OtpRepository.create_otp(PHONE, "12345", "signup")
        second = OtpRepository.create_otp(PHONE, "12345", "signup")
        assert first.salt
        assert second.salt
        assert first.salt != second.salt
        assert first.code_hash != second.code_hash
        assert first.check_code("12345")
        assert first.check_code("12345") is True
        assert not first.check_code("54321")

    def test_hash_is_not_plain_sha256(self):
        import hashlib

        raw = "12345"
        unsalted = hashlib.sha256(raw.encode()).hexdigest()
        otp = OtpCode(phone_number=PHONE, salt="abc123")
        otp.code_hash = OtpCode.hash_code(raw, otp.salt)
        assert otp.code_hash != unsalted
        assert otp.check_code(raw)


@pytest.mark.django_db
class TestLoginLockout:
    def test_lockout_after_configured_failures(self, settings):
        settings.LOGIN_MAX_FAILED_ATTEMPTS = 5
        settings.LOGIN_LOCKOUT_SECONDS = 900
        UserFactory(phone_number=PHONE, password="CorrectPass1!")
        client = APIClient()
        for _ in range(4):
            resp = client.post(
                "/api/auth/login/",
                {"phone_number": PHONE, "password": "wrong"},
                format="json",
            )
            assert resp.status_code == 400
        fifth = client.post(
            "/api/auth/login/",
            {"phone_number": PHONE, "password": "wrong"},
            format="json",
        )
        assert fifth.status_code == 429
        assert "too many failed login attempts" in str(fifth.data).lower()

        blocked = client.post(
            "/api/auth/login/",
            {"phone_number": PHONE, "password": "CorrectPass1!"},
            format="json",
        )
        assert blocked.status_code == 429

    def test_success_resets_failed_counter(self):
        UserFactory(phone_number=PHONE, password="CorrectPass1!")
        service = AuthService()
        for _ in range(2):
            with pytest.raises(BusinessException):
                service.login_user(PHONE, "wrong")
        result = service.login_user(PHONE, "CorrectPass1!")
        assert "access" in result
        with pytest.raises(BusinessException) as err:
            service.login_user(PHONE, "wrong")
        assert err.value.status_code == 400
