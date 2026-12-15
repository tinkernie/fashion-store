from django.contrib.contenttypes.models import ContentType
from django.core.files.base import ContentFile
from django.db import transaction
from .repositories import MediaRepository
from .selectors import MediaSelector
from .tasks import generate_thumbnails
from common.exceptions import BusinessException
from product_options.models import ProductOption


class MediaService:
    ALLOWED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif']
    ALLOWED_VIDEO_EXTENSIONS = ['mp4', 'webm']
    MAX_FILE_SIZE_MB = 20

    def upload_media(self, obj, file, media_type='image', alt_text='', caption='', position=0) -> dict:
        # Validate file type and size
        self._validate_file(file, media_type)
        # Every image entering the site becomes WebP (originals replaced)
        if media_type == 'image':
            from .webp import to_webp_file

            try:
                file = to_webp_file(file)
            except ValueError as exc:
                raise BusinessException(str(exc) or "Invalid image file.")
        content_type = ContentType.objects.get_for_model(obj)
        media = MediaRepository.create_media(
            content_type=content_type,
            object_id=obj.id,
            file=file,
            media_type=media_type,
            alt_text=alt_text,
            caption=caption,
            position=position,
        )
        # If image, trigger async thumbnail generation after DB commit.
        if media_type == 'image':
            media_id = str(media.id)
            transaction.on_commit(lambda: generate_thumbnails.delay(media_id))
        return self._serialize(media)

    def update_media(self, media_id: str, data: dict) -> dict:
        media = MediaSelector.get_media_by_id(media_id)
        if not media:
            raise BusinessException("Media not found.")
        updated = MediaRepository.update_media(media, **data)
        return self._serialize(updated)

    def delete_media(self, media_id: str) -> dict:
        media = MediaSelector.get_media_by_id(media_id)
        if not media:
            raise BusinessException("Media not found.")
        MediaRepository.delete_media(media)
        return {"message": "Media deleted."}

    def reorder_media(self, obj, ordered_ids: list[str]) -> dict:
        """Reorder media_libm items for a given object to match the order of IDs."""
        content_type = ContentType.objects.get_for_model(obj)
        for position, media_id in enumerate(ordered_ids):
            media = MediaSelector.get_media_by_id(media_id)
            if media and media.content_type == content_type and media.object_id == obj.id:
                MediaRepository.update_media(media, position=position)
        return {"message": "Media reordered."}

    @staticmethod
    def _sniff_signature(file):
        """Return the detected media family from the file magic bytes."""
        try:
            file.seek(0)
            header = file.read(32)
            file.seek(0)
        except Exception:
            return None
        if not header:
            return None
        if header.startswith(b"\xff\xd8\xff"):
            return "jpeg"
        if header.startswith(b"\x89PNG\r\n\x1a\n"):
            return "png"
        if len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP":
            return "webp"
        if len(header) >= 8 and header[4:8] == b"ftyp":
            brand = header[8:12] if len(header) >= 12 else b""
            if brand in (b"heic", b"heix", b"hevc", b"hevx", b"mif1", b"msf1", b"heif"):
                return "heif"
            if brand in (b"avif", b"avis"):
                return "avif"
            return "mp4"
        if header.startswith(b"\x1a\x45\xdf\xa3"):
            return "webm"
        return None

    def _validate_file(self, file, media_type):
        import os
        ext = os.path.splitext(getattr(file, "name", "") or "")[1].lower().lstrip('.')
        content_type = getattr(file, "content_type", "") or ""

        # Infer extension from content_type if extension is omitted (e.g. mobile blobs)
        if not ext and content_type:
            ct_map = {
                'image/jpeg': 'jpg',
                'image/jpg': 'jpg',
                'image/png': 'png',
                'image/webp': 'webp',
                'image/heic': 'heic',
                'image/heif': 'heif',
                'image/heic-sequence': 'heic',
                'image/heif-sequence': 'heif',
            }
            ext = ct_map.get(content_type.lower(), '')

        if media_type == 'image' and ext not in self.ALLOWED_IMAGE_EXTENSIONS:
            raise BusinessException(f"Unsupported image format. Allowed: {', '.join(self.ALLOWED_IMAGE_EXTENSIONS)}")
        if media_type == 'video' and ext not in self.ALLOWED_VIDEO_EXTENSIONS:
            raise BusinessException(f"Unsupported video format. Allowed: {', '.join(self.ALLOWED_VIDEO_EXTENSIONS)}")
        if file.size > self.MAX_FILE_SIZE_MB * 1024 * 1024:
            raise BusinessException(f"File too large. Maximum size: {self.MAX_FILE_SIZE_MB}MB")

        signature = self._sniff_signature(file)
        image_map = {
            "jpg": "jpeg",
            "jpeg": "jpeg",
            "png": "png",
            "webp": "webp",
            "heic": "heif",
            "heif": "heif",
        }
        if media_type == 'image':
            expected = image_map.get(ext)
            if expected != signature:
                raise BusinessException("File content does not match its image format.")
        elif media_type == 'video':
            if ext == 'mp4' and signature != 'mp4':
                raise BusinessException("File content does not match its video format.")
            if ext == 'webm' and signature != 'webm':
                raise BusinessException("File content does not match its video format.")

    def _serialize(self, media) -> dict:
        return {
            'id': str(media.id),
            'url': media.file.url if media.file else None,
            'media_type': media.media_type,
            'alt_text': media.alt_text,
            'caption': media.caption,
            'position': media.position,
            'metadata': media.metadata,
        }
