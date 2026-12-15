import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from common.exceptions import BusinessException
from media_libm.services import MediaService
from product_options.tests.factories import ProductOptionFactory

PNG_1X1 = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\rIDATx\x9cc\xf8\xcf"
    b"\xc0\xf0\x1f\x00\x05\x00\x01\xff\x89\x99=\x1d\x00\x00\x00\x00IEND\xaeB`\x82"
)


@pytest.mark.django_db
class TestUploadSignatureValidation:
    def test_spoofed_image_extension_is_rejected(self):
        option = ProductOptionFactory()
        fake = SimpleUploadedFile(
            "evil.jpg", b"not really an image", content_type="image/jpeg"
        )
        with pytest.raises(BusinessException):
            MediaService().upload_media(option, fake, "image")

    def test_video_extension_with_wrong_magic_is_rejected(self):
        option = ProductOptionFactory()
        fake = SimpleUploadedFile("clip.mp4", b"not a video", content_type="video/mp4")
        with pytest.raises(BusinessException):
            MediaService().upload_media(option, fake, "video")

    def test_valid_png_signature_is_accepted(self, monkeypatch):
        monkeypatch.setattr("media_libm.services.generate_thumbnails.delay", lambda *a, **k: None)
        option = ProductOptionFactory()
        upload = SimpleUploadedFile("ok.png", PNG_1X1, content_type="image/png")
        result = MediaService().upload_media(option, upload, "image")
        assert result["media_type"] == "image"
