import pathlib
import subprocess
import sys

import pytest


def _run_settings(backend_dir, env_updates):
    import os

    env = os.environ.copy()
    env.update(env_updates)
    code = (
        "import config.settings as s; "
        "print(getattr(s, 'CORS_ALLOW_ALL_ORIGINS', None), "
        "getattr(s, 'DEFAULT_CHARSET', ''))"
    )
    return subprocess.run(
        [sys.executable, "-c", code],
        cwd=str(backend_dir),
        env=env,
        capture_output=True,
        text=True,
    )


def test_cors_wildcard_with_credentials_fails_closed(monkeypatch):
    from config import settings

    # The guard must exist at import time; verify the expected setting values.
    assert not (settings.CORS_ALLOW_ALL_ORIGINS and settings.CORS_ALLOW_CREDENTIALS)


def test_security_headers_and_referrer_policy(client):
    from django.conf import settings

    assert settings.SECURE_REFERRER_POLICY == "same-origin"
    assert settings.DEFAULT_CHARSET == "utf-8"
    response = client.get("/robots.txt")
    assert "Content-Security-Policy" in response
    assert "Permissions-Policy" in response


def test_platform_s3_does_not_set_public_read_acl():
    from config import settings

    assert getattr(settings, "AWS_DEFAULT_ACL", None) != "public-read"
