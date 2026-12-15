from django.contrib.contenttypes.models import ContentType
from .models import Media
from product_options.models import ProductOption


class MediaSelector:
    @staticmethod
    def get_media_for_object(obj) -> list[Media]:
        content_type = ContentType.objects.get_for_model(obj)
        return Media.objects.filter(
            content_type=content_type,
            object_id=obj.id,
            deleted_at__isnull=True
        ).order_by('position')

    @staticmethod
    def get_media_by_id(media_id: str) -> Media or None:
        return Media.objects.filter(id=media_id, deleted_at__isnull=True).first()

    @staticmethod
    def get_media_for_product_option(option_id: str) -> list[Media]:
        option = ProductOption.objects.filter(id=option_id).first()
        if not option:
            return []
        return MediaSelector.get_media_for_object(option)

    @staticmethod
    def get_main_image_for_product(product) -> dict or None:
        # Get first product option (e.g., Color)
        option = product.options.filter(deleted_at__isnull=True).first()
        if not option:
            return None
        media = MediaSelector.get_media_for_object(option)
        if media:
            first = media[0]
            return {
                'url': first.file.url,
                'alt_text': first.alt_text,
                'thumbnail': first.metadata.get('thumbnail'),
            }
        return None

    @staticmethod
    def get_main_image_map_for_products(products) -> dict:
        """Bulk variant of get_main_image_for_product: product_id -> image URL."""
        from products.models import Product

        products = list(products)
        if not products:
            return {}
        product_ids = [p.id for p in products if getattr(p, "id", None)]
        if not product_ids:
            return {}

        first_options = {}
        for option in (
            ProductOption.objects.filter(
                product_id__in=product_ids, deleted_at__isnull=True
            )
            .order_by("display_order", "id")
            .only("id", "product_id")
        ):
            first_options.setdefault(option.product_id, option)

        image_map = {}
        option_ids = [opt.id for opt in first_options.values()]
        if option_ids:
            option_ct = ContentType.objects.get_for_model(ProductOption)
            option_media = Media.objects.filter(
                content_type=option_ct,
                object_id__in=option_ids,
                deleted_at__isnull=True,
            ).order_by("position")
            media_by_option = {}
            for media in option_media:
                media_by_option.setdefault(media.object_id, media)
            for product_id, option in first_options.items():
                media = media_by_option.get(option.id)
                if media and media.file:
                    image_map[product_id] = media.file.url

        missing = [pid for pid in product_ids if pid not in image_map]
        if missing:
            product_ct = ContentType.objects.get_for_model(Product)
            product_media = Media.objects.filter(
                content_type=product_ct,
                object_id__in=missing,
                deleted_at__isnull=True,
            ).order_by("position")
            for media in product_media:
                if media.object_id not in image_map and media.file:
                    image_map[media.object_id] = media.file.url
        return image_map
