import socket

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework import serializers

from common.tests.factories import UserFactory
from store_collections.serializers import resolve_banner_url

PNG_1X1 = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\rIDATx\x9cc\xf8\xcf"
    b"\xc0\xf0\x1f\x00\x05\x00\x01\xff\x89\x99=\x1d\x00\x00\x00\x00IEND\xaeB`\x82"
)


@pytest.mark.django_db
class TestBannerResolverSecurity:
    def test_local_media_path_traversal_is_rejected(self, settings, tmp_path):
        media_root = tmp_path / "media"
        media_root.mkdir()
        settings.MEDIA_ROOT = str(media_root)
        settings.MEDIA_URL = "/media_libm/"
        with pytest.raises(serializers.ValidationError):
            resolve_banner_url("/media_libm/../../../etc/passwd")
        outside = tmp_path / "secret.png"
        outside.write_bytes(PNG_1X1)
        with pytest.raises(serializers.ValidationError):
            resolve_banner_url("/media_libm/../secret.png")

    def test_local_media_file_with_valid_signature_is_accepted(self, settings, tmp_path):
        media_root = tmp_path / "media"
        media_root.mkdir()
        (media_root / "ok.png").write_bytes(PNG_1X1)
        settings.MEDIA_ROOT = str(media_root)
        settings.MEDIA_URL = "/media_libm/"
        content = resolve_banner_url("/media_libm/ok.png")
        assert content.read() == PNG_1X1

    def test_remote_http_url_is_rejected(self):
        with pytest.raises(serializers.ValidationError):
            resolve_banner_url("http://example.com/a.png")

    def test_remote_private_ip_is_rejected(self, monkeypatch):
        def fake_getaddrinfo(host, port, type=None):
            return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", port))]

        monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)
        with pytest.raises(serializers.ValidationError):
            resolve_banner_url("https://example.com/a.png")

    def test_remote_redirect_is_not_followed(self, monkeypatch):
        class FakeResponse:
            status_code = 302
            headers = {}

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

        def fake_get(url, **kwargs):
            assert kwargs.get("allow_redirects") is False
            return FakeResponse()

        monkeypatch.setattr(
            socket,
            "getaddrinfo",
            lambda host, port, type=None: [
                (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port))
            ],
        )
        monkeypatch.setattr("requests.get", fake_get)
        with pytest.raises(serializers.ValidationError):
            resolve_banner_url("https://example.com/a.png")

    def test_upload_field_accepts_valid_file(self):
        upload = SimpleUploadedFile("banner.png", PNG_1X1, content_type="image/png")
        from store_collections.serializers import HeroBannerField

        field = HeroBannerField()
        value = field.to_internal_value(upload)
        assert value.name == "banner.png"
