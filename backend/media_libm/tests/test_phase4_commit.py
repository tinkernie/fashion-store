import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import transaction

from media_libm.services import MediaService
from product_options.tests.factories import ProductOptionFactory

PNG_1X1 = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\rIDATx\x9cc\xf8\xcf"
    b"\xc0\xf0\x1f\x00\x05\x00\x01\xff\x89\x99=\x1d\x00\x00\x00\x00IEND\xaeB`\x82"
)


@pytest.mark.django_db(transaction=True)
def test_thumbnail_task_runs_only_after_commit(monkeypatch):
    calls = []
    monkeypatch.setattr(
        "media_libm.services.generate_thumbnails.delay",
        lambda media_id: calls.append(media_id),
    )
    option = ProductOptionFactory()
    upload = SimpleUploadedFile("commit.png", PNG_1X1, content_type="image/png")
    with transaction.atomic():
        result = MediaService().upload_media(option, upload, "image")
        assert calls == []
    assert calls == [result["id"]]
