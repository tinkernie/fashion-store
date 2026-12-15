import pytest
from django.contrib.auth.hashers import identify_hasher, make_password

from common.tests.factories import UserFactory


def test_new_passwords_use_argon2_first():
    encoded = make_password("StrongPass1!")
    assert identify_hasher(encoded).algorithm == "argon2"


@pytest.mark.django_db
def test_user_password_is_argon2():
    user = UserFactory()
    user.set_password("StrongPass1!")
    user.save()
    user.refresh_from_db()
    assert user.password.startswith("argon2$")
    assert user.check_password("StrongPass1!")
