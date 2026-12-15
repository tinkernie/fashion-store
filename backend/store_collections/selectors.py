from django.utils import timezone
from django.db.models import Prefetch
from django.db import models
from .models import Collection, CollectionProduct


def _product_links_prefetch():
    from variants.models import Variant

    link_qs = (
        CollectionProduct.objects.select_related("product", "product__category")
        .prefetch_related(
            Prefetch("product__variants", queryset=Variant.objects.filter(deleted_at__isnull=True)),
            "product__variants__inventory",
        )
        .order_by("position", "id")
    )
    return Prefetch("product_links", queryset=link_qs)


class CollectionSelector:
    @staticmethod
    def get_visible_collections() -> list[Collection]:
        """Return active collections currently within their publication window."""
        now = timezone.now()
        return (
            Collection.objects.filter(is_active=True)
            .filter(
                models.Q(published_from__isnull=True)
                | models.Q(published_from__lte=now)
            )
            .filter(
                models.Q(published_until__isnull=True)
                | models.Q(published_until__gte=now)
            )
            .order_by("-priority", "-created_at")
            .prefetch_related(_product_links_prefetch())
        )

    @staticmethod
    def get_collection_by_slug(slug: str) -> Collection or None:
        now = timezone.now()
        return (
            Collection.objects.filter(
                slug=slug,
                is_active=True,
            )
            .filter(
                models.Q(published_from__isnull=True)
                | models.Q(published_from__lte=now)
            )
            .filter(
                models.Q(published_until__isnull=True)
                | models.Q(published_until__gte=now)
            )
            .prefetch_related(_product_links_prefetch())
            .first()
        )

    @staticmethod
    def get_collection_by_id(collection_id) -> Collection or None:
        return (
            Collection.objects.filter(id=collection_id)
            .prefetch_related(_product_links_prefetch())
            .first()
        )

    @staticmethod
    def get_all_collections_admin() -> list[Collection]:
        return (
            Collection.objects.filter(deleted_at__isnull=True)
            .prefetch_related(_product_links_prefetch())
        )
