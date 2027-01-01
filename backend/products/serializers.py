import re

from rest_framework import serializers
from .models import Product, ProductImage


# --- Size guide -----------------------------------------------------------
# One JSON document per product: ordered `sizes` (table columns) and ordered
# `measurements` (table rows) whose `values` map is keyed by size id. Cells
# are free-form strings, so "50", "50cm" and "۵۰" are all valid.
SIZE_GUIDE_MAX_SIZES = 12
SIZE_GUIDE_MAX_MEASUREMENTS = 20
SIZE_GUIDE_MAX_SIZE_LABEL = 40
SIZE_GUIDE_MAX_MEASUREMENT_LABEL = 100
SIZE_GUIDE_MAX_CELL_VALUE = 50
SIZE_GUIDE_ID_RE = re.compile(r"^[\w-]{1,64}$")


def normalize_size_guide_data(data):
    """Return only well-formed parts of a stored guide.

    Tolerant reader: the write serializer already guarantees this shape, but
    historical/hand-edited rows must never break the public product payload.
    """
    if not isinstance(data, dict):
        data = {}

    sizes = []
    seen_size_ids = set()
    for item in data.get("sizes") or []:
        if not isinstance(item, dict):
            continue
        item_id = item.get("id")
        label = item.get("label")
        if not isinstance(item_id, str) or not SIZE_GUIDE_ID_RE.match(item_id):
            continue
        if item_id in seen_size_ids:
            continue
        if not isinstance(label, str) or not label.strip():
            continue
        seen_size_ids.add(item_id)
        sizes.append({"id": item_id, "label": label.strip()})

    measurements = []
    seen_measurement_ids = set()
    for item in data.get("measurements") or []:
        if not isinstance(item, dict):
            continue
        item_id = item.get("id")
        label = item.get("label")
        if not isinstance(item_id, str) or not SIZE_GUIDE_ID_RE.match(item_id):
            continue
        if item_id in seen_measurement_ids:
            continue
        if not isinstance(label, str) or not label.strip():
            continue
        raw_values = item.get("values")
        values = {}
        if isinstance(raw_values, dict):
            for key, value in raw_values.items():
                if key not in seen_size_ids or not isinstance(value, str):
                    continue
                cleaned = value.strip()
                if cleaned:
                    values[key] = cleaned
        seen_measurement_ids.add(item_id)
        measurements.append({"id": item_id, "label": label.strip(), "values": values})

    return {"sizes": sizes, "measurements": measurements}


def admin_size_guide_payload(guide):
    """Admin read shape. No row = version 0, so a new guide is created with 0."""
    if guide is None:
        return {"sizes": [], "measurements": [], "version": 0, "updated_at": None}
    data = normalize_size_guide_data(guide.data)
    return {
        "sizes": data["sizes"],
        "measurements": data["measurements"],
        "version": guide.version,
        "updated_at": guide.updated_at.isoformat() if guide.updated_at else None,
    }


def public_size_guide_payload(guide):
    """Public read shape: same arrays/ordering the admin preview renders."""
    data = normalize_size_guide_data(guide.data)
    return {"sizes": data["sizes"], "measurements": data["measurements"]}


class SizeGuideWriteSerializer(serializers.Serializer):
    """Validate and normalize a whole size-guide table replacement.

    `version` is the optimistic-concurrency token the admin loaded.
    `confirm_deletions` acknowledges removal of populated columns/rows.

    Frontend contract for `id`: generate a fresh UUID for every newly added
    size or measurement, and send the existing id unchanged when renaming or
    reordering. Ids are the identity that keeps cell values attached; the
    backend never mints or recycles them.
    """

    version = serializers.IntegerField(min_value=0)
    sizes = serializers.ListField(child=serializers.DictField(), allow_empty=True)
    measurements = serializers.ListField(child=serializers.DictField(), allow_empty=True)
    confirm_deletions = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs):
        sizes = self._clean_sizes(attrs.get("sizes") or [])
        size_ids = {size["id"] for size in sizes}
        measurements = self._clean_measurements(attrs.get("measurements") or [], size_ids)
        if size_ids & {m["id"] for m in measurements}:
            raise serializers.ValidationError(
                {"measurements": ["Size and measurement ids must be unique across the guide."]}
            )
        attrs["sizes"] = sizes
        attrs["measurements"] = measurements
        return attrs

    def _clean_sizes(self, items):
        errors = []
        if len(items) > SIZE_GUIDE_MAX_SIZES:
            errors.append(f"At most {SIZE_GUIDE_MAX_SIZES} sizes are allowed.")
        cleaned = []
        seen_ids = set()
        seen_labels = set()
        for index, item in enumerate(items):
            if not isinstance(item, dict):
                errors.append(f"Size #{index + 1} must be an object.")
                continue
            item_id = item.get("id")
            label = item.get("label")
            row_errors = []
            if not isinstance(item_id, str) or not SIZE_GUIDE_ID_RE.match(item_id):
                row_errors.append(
                    "id must be a string of 1-64 letters, digits, underscores or dashes"
                )
            elif item_id in seen_ids:
                row_errors.append(f"duplicate id {item_id!r}")
            if not isinstance(label, str) or not label.strip():
                row_errors.append("label is required")
            elif len(label.strip()) > SIZE_GUIDE_MAX_SIZE_LABEL:
                row_errors.append(
                    f"label must be at most {SIZE_GUIDE_MAX_SIZE_LABEL} characters"
                )
            elif label.strip().casefold() in seen_labels:
                row_errors.append(f"duplicate label {label.strip()!r}")
            if row_errors:
                errors.append(f"Size #{index + 1}: " + "; ".join(row_errors))
                continue
            seen_ids.add(item_id)
            seen_labels.add(label.strip().casefold())
            cleaned.append({"id": item_id, "label": label.strip()})
        if errors:
            raise serializers.ValidationError({"sizes": errors})
        return cleaned

    def _clean_measurements(self, items, size_ids):
        errors = []
        if len(items) > SIZE_GUIDE_MAX_MEASUREMENTS:
            errors.append(f"At most {SIZE_GUIDE_MAX_MEASUREMENTS} measurements are allowed.")
        cleaned = []
        seen_ids = set()
        seen_labels = set()
        for index, item in enumerate(items):
            if not isinstance(item, dict):
                errors.append(f"Measurement #{index + 1} must be an object.")
                continue
            item_id = item.get("id")
            label = item.get("label")
            raw_values = item.get("values")
            if raw_values is None:
                raw_values = {}
            row_errors = []
            if not isinstance(item_id, str) or not SIZE_GUIDE_ID_RE.match(item_id):
                row_errors.append(
                    "id must be a string of 1-64 letters, digits, underscores or dashes"
                )
            elif item_id in seen_ids:
                row_errors.append(f"duplicate id {item_id!r}")
            if not isinstance(label, str) or not label.strip():
                row_errors.append("label is required")
            elif len(label.strip()) > SIZE_GUIDE_MAX_MEASUREMENT_LABEL:
                row_errors.append(
                    f"label must be at most {SIZE_GUIDE_MAX_MEASUREMENT_LABEL} characters"
                )
            elif label.strip().casefold() in seen_labels:
                row_errors.append(f"duplicate label {label.strip()!r}")
            values = {}
            if not isinstance(raw_values, dict):
                row_errors.append("values must be an object keyed by size id")
            else:
                for key, value in raw_values.items():
                    if not isinstance(key, str) or key not in size_ids:
                        row_errors.append(f"value key {key!r} does not match any size id")
                        continue
                    if not isinstance(value, str):
                        row_errors.append(f"value for size {key!r} must be a string")
                        continue
                    cleaned_value = value.strip()
                    if len(cleaned_value) > SIZE_GUIDE_MAX_CELL_VALUE:
                        row_errors.append(
                            f"value for size {key!r} must be at most "
                            f"{SIZE_GUIDE_MAX_CELL_VALUE} characters"
                        )
                        continue
                    if cleaned_value:
                        values[key] = cleaned_value
            if row_errors:
                errors.append(f"Measurement #{index + 1}: " + "; ".join(row_errors))
                continue
            seen_ids.add(item_id)
            seen_labels.add(label.strip().casefold())
            cleaned.append({"id": item_id, "label": label.strip(), "values": values})
        if errors:
            raise serializers.ValidationError({"measurements": errors})
        return cleaned


class ProductImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = ProductImage
        fields = ("id", "url", "image_url", "alt_text", "position", "is_cover")

    def get_url(self, obj):
        if obj.image:
            request = self.context.get("request")
            if request:
                return request.build_absolute_uri(obj.image.url)
            return obj.image.url
        return obj.image_url or ""


class SetItemInputField(serializers.Field):
    """Accept [{product_id, sort_order}] or an ordered list of product ids."""

    def to_internal_value(self, data):
        if not isinstance(data, list):
            raise serializers.ValidationError("set_items must be a list.")
        if len(data) > 8:
            raise serializers.ValidationError("A product can have at most 8 set items.")
        cleaned = []
        for index, item in enumerate(data):
            if isinstance(item, dict):
                raw_id = item.get("product_id") or item.get("id")
                raw_order = item.get("sort_order", index)
            else:
                raw_id = item
                raw_order = index
            product_id = serializers.UUIDField().to_internal_value(raw_id)
            try:
                sort_order = int(raw_order if raw_order is not None else index)
            except (TypeError, ValueError):
                raise serializers.ValidationError("sort_order must be an integer.")
            if sort_order < 0:
                raise serializers.ValidationError("sort_order must be zero or positive.")
            cleaned.append({"product_id": str(product_id), "sort_order": sort_order})
        return cleaned

    def to_representation(self, value):
        return value


class ProductCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=300)
    slug = serializers.SlugField(allow_unicode=True, required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True)
    category_id = serializers.UUIDField(required=False, allow_null=True)
    collection_id = serializers.UUIDField(required=False, allow_null=True)
    price = serializers.IntegerField(min_value=0, required=False)
    discount_price = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    discount_percent = serializers.IntegerField(min_value=0, max_value=99, required=False, allow_null=True)
    image_url = serializers.CharField(required=False, allow_blank=True)
    images = serializers.ListField(required=False, allow_empty=True)
    weight = serializers.IntegerField(min_value=1, required=False, default=1)
    status = serializers.ChoiceField(
        choices=["draft", "published", "archived", "active"], default="published"
    )
    seo_metadata = serializers.JSONField(required=False, default=dict)
    metadata = serializers.JSONField(required=False, default=dict)
    set_items = SetItemInputField(required=False)

    def validate(self, attrs):
        if attrs.get("status") == "active":
            attrs["status"] = "published"
        if not attrs.get("slug"):
            import time
            from django.utils.text import slugify
            base = slugify(attrs.get("title", ""), allow_unicode=True) or "product"
            attrs["slug"] = f"{base}-{int(time.time())}"
        return attrs


class ProductUpdateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=300, required=False)
    slug = serializers.SlugField(allow_unicode=True, required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True)
    category_id = serializers.UUIDField(required=False, allow_null=True)
    collection_id = serializers.UUIDField(required=False, allow_null=True)
    price = serializers.IntegerField(min_value=0, required=False)
    apply_price_to_variants = serializers.BooleanField(required=False, default=True)
    discount_price = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    discount_percent = serializers.IntegerField(min_value=0, max_value=99, required=False, allow_null=True)
    image_url = serializers.CharField(required=False, allow_blank=True)
    images = serializers.ListField(required=False, allow_empty=True)
    weight = serializers.IntegerField(min_value=1, required=False)
    status = serializers.ChoiceField(
        choices=["draft", "published", "archived", "active"], required=False
    )
    seo_metadata = serializers.JSONField(required=False)
    metadata = serializers.JSONField(required=False)
    set_items = SetItemInputField(required=False)

    def validate(self, attrs):
        if attrs.get("status") == "active":
            attrs["status"] = "published"
        return attrs


class RelatedProductCardSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField()
    slug = serializers.SlugField()
    price = serializers.SerializerMethodField()
    discount_price = serializers.SerializerMethodField()
    discount_percent = serializers.IntegerField(allow_null=True)
    discount_expires_at = serializers.DateTimeField(allow_null=True)
    is_discount_active = serializers.SerializerMethodField()
    imageUrl = serializers.SerializerMethodField()
    image_url = serializers.SerializerMethodField()
    category = serializers.CharField(source="category.name", default="", allow_null=True)
    category_slug = serializers.CharField(source="category.slug", default="", allow_null=True)
    average_rating = serializers.SerializerMethodField()
    reviews_count = serializers.SerializerMethodField()
    is_manual_pin = serializers.SerializerMethodField()

    def get_price(self, obj):
        try:
            variant = obj.variants.filter(deleted_at__isnull=True).first()
            if variant and variant.price is not None:
                return int(round(float(variant.price)))
        except Exception:
            pass
        if obj.metadata and "price" in obj.metadata:
            try:
                return int(round(float(obj.metadata["price"])))
            except Exception:
                pass
        return 0

    def get_discount_price(self, obj):
        val = getattr(obj, "discount_price", None)
        if val is None:
            return None
        try:
            return int(val)
        except Exception:
            return None

    def get_is_discount_active(self, obj):
        try:
            return bool(obj.is_discount_active)
        except Exception:
            return False

    def get_imageUrl(self, obj):
        if hasattr(obj, "images"):
            cover = obj.images.filter(deleted_at__isnull=True, is_cover=True).first()
            if not cover:
                cover = obj.images.filter(deleted_at__isnull=True).order_by("position").first()
            if cover and cover.url:
                return cover.url
        if obj.metadata and "image_url" in obj.metadata:
            return obj.metadata["image_url"]
        if obj.metadata and "imageUrl" in obj.metadata:
            return obj.metadata["imageUrl"]
        return ""

    def get_image_url(self, obj):
        return self.get_imageUrl(obj)

    def get_average_rating(self, obj):
        if hasattr(obj, "annotated_avg_rating"):
            avg = obj.annotated_avg_rating
            return None if avg is None else round(float(avg), 1)
        from django.db.models import Avg
        from .models import Review
        agg = Review.objects.filter(product=obj, status="approved", deleted_at__isnull=True).aggregate(avg=Avg("rating"))
        avg = agg["avg"]
        return None if avg is None else round(float(avg), 1)

    def get_reviews_count(self, obj):
        if hasattr(obj, "annotated_reviews_count"):
            return int(obj.annotated_reviews_count or 0)
        from .models import Review
        return Review.objects.filter(product=obj, status="approved", deleted_at__isnull=True).count()

    def get_is_manual_pin(self, obj):
        return bool(getattr(obj, "is_manual_pin", False))


class ProductDetailSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="title", read_only=True)
    category = serializers.CharField(source="category.name", read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True)
    category_slug = serializers.CharField(source="category.slug", read_only=True)
    collections = serializers.SerializerMethodField()
    price = serializers.SerializerMethodField()
    imageUrl = serializers.SerializerMethodField()
    image_url = serializers.SerializerMethodField()
    images = serializers.SerializerMethodField()
    stock_quantity = serializers.SerializerMethodField()
    inventory_count = serializers.SerializerMethodField()
    variants = serializers.SerializerMethodField()
    average_rating = serializers.SerializerMethodField()
    reviews_count = serializers.SerializerMethodField()
    discount_percent = serializers.SerializerMethodField()
    discount_price = serializers.SerializerMethodField()
    discount_expires_at = serializers.DateTimeField(read_only=True)
    is_discount_active = serializers.SerializerMethodField()
    related_products = serializers.SerializerMethodField()
    complete_look = serializers.SerializerMethodField()
    set_items = serializers.SerializerMethodField()
    seo_schema = serializers.SerializerMethodField()
    meta_title = serializers.SerializerMethodField()
    meta_description = serializers.SerializerMethodField()
    canonical_url = serializers.SerializerMethodField()
    breadcrumbs = serializers.SerializerMethodField()
    og_image = serializers.SerializerMethodField()
    hreflang = serializers.SerializerMethodField()
    size_guide = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = (
            "id", "insta_id", "title", "name", "slug", "description", "category_id", "category_name", "category_slug", "category",
            "price", "imageUrl", "image_url", "images", "stock_quantity", "inventory_count",
            "status", "seo_metadata", "metadata", "collections", "variants",
            "average_rating", "reviews_count",
            "discount_percent", "discount_price", "discount_expires_at", "is_discount_active",
            "related_products", "complete_look", "set_items", "seo_schema",
            "meta_title", "meta_description", "canonical_url", "breadcrumbs", "og_image", "hreflang",
            "size_guide",
            "created_at", "updated_at",
        )

    def get_variants(self, product):
        if hasattr(product, "variants"):
            from variants.serializers import VariantDetailSerializer
            return VariantDetailSerializer(
                product.variants.filter(deleted_at__isnull=True),
                many=True
            ).data
        return []


    def get_collections(self, product):
        return [
            {"id": str(c.id), "slug": c.slug, "name": c.name}
            for c in product.collections.all()
        ]

    def get_price(self, product):
        if hasattr(product, "variants"):
            first_variant = product.variants.filter(deleted_at__isnull=True).first()
            if first_variant and first_variant.price is not None:
                try:
                    return int(round(float(first_variant.price)))
                except (ValueError, TypeError):
                    return 0
        if product.metadata and "price" in product.metadata:
            try:
                return int(round(float(product.metadata["price"])))
            except (ValueError, TypeError):
                pass
        return 0

    def get_imageUrl(self, product):
        return self._get_image(product)

    def get_image_url(self, product):
        return self._get_image(product)

    def get_stock_quantity(self, product):
        return self._get_total_stock(product)

    def get_inventory_count(self, product):
        return self._get_total_stock(product)

    def _get_total_stock(self, product):
        real_variants = product.variants.filter(
            deleted_at__isnull=True
        ).exclude(sku__endswith="-DEFAULT")

        if real_variants.exists():
            total = 0
            for variant in real_variants:
                if hasattr(variant, "inventory") and variant.inventory:
                    total += variant.inventory.available_quantity
            return total

        # Fallback for simple products: they carry no real variants, only the
        # system-seeded {slug}-DEFAULT placeholder holds their stock.
        default_var = product.variants.filter(
            deleted_at__isnull=True, sku__endswith="-DEFAULT"
        ).first()
        if default_var and hasattr(default_var, "inventory") and default_var.inventory:
            return default_var.inventory.available_quantity

        return 0

    def get_images(self, product):
        if hasattr(product, "images"):
            imgs = product.images.filter(deleted_at__isnull=True).order_by("position")
            if imgs.exists():
                return ProductImageSerializer(imgs, many=True, context=self.context).data
        if product.metadata and "images" in product.metadata and isinstance(product.metadata["images"], list):
            res = []
            for idx, item in enumerate(product.metadata["images"]):
                if isinstance(item, dict):
                    res.append(item)
                elif isinstance(item, str):
                    res.append({
                        "id": f"meta-{idx}",
                        "url": item,
                        "position": idx,
                        "is_cover": idx == 0,
                    })
            return res
        single = self._get_image(product)
        return [{"id": "main", "url": single, "position": 0, "is_cover": True}] if single else []

    def _get_image(self, product):
        if hasattr(product, "images"):
            cover_img = product.images.filter(deleted_at__isnull=True, is_cover=True).first()
            if not cover_img:
                cover_img = product.images.filter(deleted_at__isnull=True).order_by("position").first()
            if cover_img and cover_img.url:
                return cover_img.url
        if product.metadata and "image_url" in product.metadata:
            return product.metadata["image_url"]
        if product.metadata and "imageUrl" in product.metadata:
            return product.metadata["imageUrl"]
        if product.metadata and "images" in product.metadata and len(product.metadata["images"]) > 0:
            first = product.metadata["images"][0]
            return first if isinstance(first, str) else first.get("url", "")
        try:
            from media_libm.selectors import MediaSelector
            main_img = MediaSelector.get_main_image_for_product(product)
            if main_img and main_img.get("url"):
                return main_img["url"]
        except Exception:
            pass
        return ""

    def get_average_rating(self, product):
        # Use annotated value if present to avoid N+1
        if hasattr(product, "annotated_avg_rating"):
            avg = product.annotated_avg_rating
            if avg is None:
                return None
            try:
                return round(float(avg), 1)
            except Exception:
                return None
        # Fallback: query directly (for products not fetched via selector)
        from django.db.models import Avg, Q
        from .models import Review
        agg = Review.objects.filter(
            product=product, status="approved", deleted_at__isnull=True
        ).aggregate(avg=Avg("rating"))
        avg = agg["avg"]
        if avg is None:
            return None
        return round(float(avg), 1)

    def get_reviews_count(self, product):
        if hasattr(product, "annotated_reviews_count"):
            try:
                return int(product.annotated_reviews_count or 0)
            except Exception:
                return 0
        from .models import Review
        return Review.objects.filter(
            product=product, status="approved", deleted_at__isnull=True
        ).count()

    def get_discount_percent(self, product):
        return getattr(product, "discount_percent", None)

    def get_discount_price(self, product):
        val = getattr(product, "discount_price", None)
        if val is None:
            return None
        try:
            return int(val)
        except Exception:
            return None

    def get_is_discount_active(self, product):
        try:
            return bool(product.is_discount_active)
        except Exception:
            return False

    def get_related_products(self, product):
        # Manual pins only (relation_type=suggested) — the system never
        # injects picks by itself; see the admin related/auto-fill action.
        if self.context.get("include_related") is False:
            return []
        try:
            limit = self.context.get("related_limit", 8)
            if isinstance(limit, str):
                limit = int(limit)
            limit = min(max(int(limit), 1), 8)
            from .selectors import ProductSelector
            related = ProductSelector.get_related_products(product, limit=limit)
            return RelatedProductCardSerializer(related, many=True, context=self.context).data
        except Exception:
            return []

    def get_complete_look(self, product):
        # Manual only, no auto fallback, max 6
        if self.context.get("include_related") is False:
            return []
        try:
            limit = self.context.get("complete_look_limit", 6)
            if isinstance(limit, str):
                limit = int(limit)
            limit = min(max(int(limit), 1), 6)
            from .selectors import ProductSelector
            complete = ProductSelector.get_complete_look_products(product, limit=limit)
            return RelatedProductCardSerializer(complete, many=True, context=self.context).data
        except Exception:
            return []

    def get_set_items(self, product):
        # Single-product payloads carry the linked look items; list endpoints
        # stay lean unless explicitly requested.
        if self.context.get("include_related") is False and not self.context.get(
            "include_set_items"
        ):
            return []
        from .selectors import ProductSelector

        rows = ProductSelector.get_set_items(product)
        return [self._serialize_set_item(row) for row in rows]

    @staticmethod
    def _linked_variants(linked):
        cached = getattr(linked, "_prefetched_objects_cache", {}) or {}
        if "variants" in cached:
            return list(linked.variants.all())
        from django.db.models import Prefetch
        from variants.models import Variant, VariantOption

        qs = (
            Variant.objects.filter(
                product=linked,
                deleted_at__isnull=True,
                status=Variant.Status.PUBLISHED,
            )
            .select_related("inventory")
            .prefetch_related(
                Prefetch(
                    "variantoption_set",
                    queryset=VariantOption.objects.select_related(
                        "option", "option_value"
                    ),
                )
            )
        )
        return list(qs)

    @staticmethod
    def _linked_image(linked):
        cached = getattr(linked, "_prefetched_objects_cache", {}) or {}
        if "images" in cached:
            images = list(linked.images.all())
        else:
            images = list(
                linked.images.filter(deleted_at__isnull=True).order_by("position")
            )
        cover = None
        for img in images:
            if img.is_cover and img.url:
                cover = img
                break
        if cover is None:
            for img in images:
                if img.url:
                    cover = img
                    break
        if cover is not None:
            return cover.url
        meta = linked.metadata or {}
        return meta.get("image_url") or meta.get("imageUrl") or ""

    def _serialize_set_item(self, row):
        linked = row.linked_product
        image = self._linked_image(linked)
        active_discount = bool(getattr(linked, "is_discount_active", False))
        product_discount_price = (
            int(linked.discount_price)
            if active_discount and linked.discount_price is not None
            else None
        )

        variant_rows = []
        product_price = None
        for variant in self._linked_variants(linked):
            inv = getattr(variant, "inventory", None) if hasattr(variant, "inventory") else None
            available = inv.available_quantity if inv else 0
            reserved = inv.reserved_quantity if inv else 0
            in_stock = max(available - reserved, 0) > 0
            price = int(round(float(variant.price))) if variant.price is not None else 0
            if product_price is None:
                product_price = price
            options = [
                {
                    "option_id": str(item.option_id),
                    "option_name": item.option.name,
                    "value_id": str(item.option_value_id),
                    "value": item.option_value.value,
                }
                for item in variant.variantoption_set.all()
            ]
            variant_rows.append({
                "id": str(variant.id),
                "sku": variant.sku,
                "price": price,
                "discount_price": product_discount_price,
                "available_quantity": available,
                "in_stock": in_stock,
                "options": options,
            })

        if product_price is None:
            meta = linked.metadata or {}
            try:
                product_price = int(round(float(meta.get("price", 0))))
            except (TypeError, ValueError):
                product_price = 0
        in_stock = any(v["in_stock"] for v in variant_rows)

        return {
            "id": str(linked.id),
            "name": linked.title,
            "title": linked.title,
            "slug": linked.slug,
            "main_image": image,
            "thumbnail": image,
            "price": product_price,
            "discount_price": product_discount_price,
            "discount_percent": linked.discount_percent if active_discount else None,
            "in_stock": in_stock,
            "sort_order": row.sort_order,
            "variants": variant_rows,
        }

    def get_seo_schema(self, product):
        try:
            from django.conf import settings
            base = getattr(settings, "FRONTEND_URL", "http://localhost:3000").rstrip("/")
            price_val = self.get_price(product)
            images = self.get_images(product)
            img_list = [img.get("url") for img in images if img.get("url")] if isinstance(images, list) else []
            if not img_list:
                single = self._get_image(product)
                if single:
                    img_list = [single]
            rating = self.get_average_rating(product)
            count = self.get_reviews_count(product)
            # Breadcrumbs for schema
            breadcrumbs = self.get_breadcrumbs(product)
            breadcrumb_items = []
            for idx, bc in enumerate(breadcrumbs):
                breadcrumb_items.append({"@type": "ListItem", "position": idx + 1, "name": bc["name"], "item": bc["url"]})
            breadcrumb_items.append({"@type": "ListItem", "position": len(breadcrumb_items) + 1, "name": product.title, "item": f"{base}/products/{product.slug}"})
            schema = {
                "@context": "https://schema.org",
                "@type": "Product",
                "name": product.title,
                "description": (product.description or "")[:300],
                "sku": product.slug,
                "url": f"{base}/products/{product.slug}",
                "image": img_list[:5],
                "category": product.category.name if product.category else None,
                "offers": {
                    "@type": "Offer",
                    "priceCurrency": "IRR",
                    "price": price_val,
                    "availability": "https://schema.org/InStock" if self.get_stock_quantity(product) > 0 else "https://schema.org/OutOfStock",
                    "url": f"{base}/products/{product.slug}",
                },
                "breadcrumb": {"@type": "BreadcrumbList", "itemListElement": breadcrumb_items},
            }
            if rating is not None and count:
                schema["aggregateRating"] = {"@type": "AggregateRating", "ratingValue": rating, "reviewCount": count}
            return schema
        except Exception:
            return None

    def get_meta_title(self, product):
        try:
            # Priority: seo_metadata.meta_title > title + category + brand
            meta = product.seo_metadata or {}
            if meta.get("meta_title"):
                return meta["meta_title"]
            if meta.get("title"):
                return meta["title"]
            cat = product.category.name if product.category else ""
            suffix = f" — {cat} | Luxe" if cat else " | Luxe"
            return f"{product.title}{suffix}"[:70]
        except Exception:
            return product.title

    def get_meta_description(self, product):
        try:
            meta = product.seo_metadata or {}
            if meta.get("meta_description"):
                return meta["meta_description"][:160]
            if meta.get("description"):
                return meta["description"][:160]
            desc = (product.description or "").strip()
            if len(desc) > 160:
                desc = desc[:157] + "..."
            if not desc:
                cat = product.category.name if product.category else "فشن"
                return f"خرید {product.title} از دسته {cat} با بهترین قیمت و ارسال سریع از فروشگاه لوکس."[:160]
            return desc
        except Exception:
            return (product.description or "")[:160]

    def get_canonical_url(self, product):
        try:
            from django.conf import settings
            base = getattr(settings, "FRONTEND_URL", "http://localhost:3000").rstrip("/")
            return f"{base}/products/{product.slug}"
        except Exception:
            return f"/products/{product.slug}"

    def get_hreflang(self, product):
        try:
            from django.conf import settings
            base = getattr(settings, "FRONTEND_URL", "http://localhost:3000").rstrip("/")
            url = f"{base}/products/{product.slug}"
            return [{"hreflang": "fa-IR", "href": url}, {"hreflang": "x-default", "href": url}]
        except Exception:
            return []

    def get_breadcrumbs(self, product):
        try:
            from django.conf import settings
            base = getattr(settings, "FRONTEND_URL", "http://localhost:3000").rstrip("/")
            crumbs = [{"name": "خانه", "url": base}]
            if product.category:
                # Build ancestor chain via MPTT
                ancestors = []
                cat = product.category
                # Walk up parent chain
                curr = cat
                while curr:
                    ancestors.insert(0, {"name": curr.name, "url": f"{base}/categories/{curr.slug}"})
                    curr = curr.parent if hasattr(curr, "parent") else None
                    if len(ancestors) > 5:
                        break
                crumbs.extend(ancestors)
            return crumbs
        except Exception:
            return []

    def get_og_image(self, product):
        try:
            return self._get_image(product)
        except Exception:
            return ""

    def get_size_guide(self, product):
        # Only the single-product payload carries the guide; list endpoints
        # stay lean and query-free (opt in via context).
        if not self.context.get("include_size_guide"):
            return None
        guide = getattr(product, "size_guide", None)
        if guide is None:
            return None
        return public_size_guide_payload(guide)


from .models import Review


class ReviewSerializer(serializers.ModelSerializer):
    product_id = serializers.UUIDField(source="product.id", read_only=True)
    product_title = serializers.CharField(source="product.title", read_only=True)
    product_slug = serializers.SlugField(source="product.slug", read_only=True)
    product_image = serializers.SerializerMethodField()
    user_name = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = (
            "id",
            "product_id",
            "product_title",
            "product_slug",
            "product_image",
            "user_name",
            "rating",
            "text",
            "status",
            "created_at",
            "updated_at",
        )

    def get_user_name(self, review):
        if review.user:
            name = f"{review.user.first_name} {review.user.last_name}".strip()
            if name:
                return name
            if getattr(review.user, "phone_number", None):
                return review.user.phone_number
        if review.user_name and review.user_name.strip() and review.user_name.strip() != "کاربر خریدار":
            return review.user_name.strip()
        return "کاربر خریدار"

    def get_product_image(self, review):
        product = review.product
        if product.metadata and "image_url" in product.metadata:
            return product.metadata["image_url"]
        if product.metadata and "imageUrl" in product.metadata:
            return product.metadata["imageUrl"]
        return ""


class ReviewCreateSerializer(serializers.Serializer):
    user_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default=None)
    rating = serializers.IntegerField(min_value=1, max_value=5, default=5)
    text = serializers.CharField(min_length=3)


class DiscountSectionActivateSerializer(serializers.Serializer):
    product_ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1, allow_empty=False
    )
    discount_percent = serializers.IntegerField(
        min_value=1,
        max_value=99,
        error_messages={
            "min_value": "Discount must be between 1 and 99.",
            "max_value": "Discount must be between 1 and 99.",
        },
    )
    expires_at = serializers.DateTimeField(required=False, allow_null=True, default=None)


class DiscountSectionProductSerializer(serializers.Serializer):
    product_id = serializers.UUIDField()


class DiscountSectionSetPercentSerializer(serializers.Serializer):
    discount_percent = serializers.IntegerField(
        min_value=1,
        max_value=99,
        error_messages={
            "min_value": "Discount must be between 1 and 99.",
            "max_value": "Discount must be between 1 and 99.",
        },
    )
    product_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, allow_empty=True, default=None
    )
    expires_at = serializers.DateTimeField(required=False, allow_null=True, default=None)


class DiscountSectionContentSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=300, required=False, allow_blank=True)
    subtitle = serializers.CharField(max_length=500, required=False, allow_blank=True)
    cta_text = serializers.CharField(max_length=100, required=False, allow_blank=True)
    cta_link = serializers.CharField(max_length=500, required=False, allow_blank=True)
    background_image = serializers.URLField(required=False, allow_blank=True)
    collection_slug = serializers.SlugField(required=False, allow_null=True, default=None)

    def validate_cta_link(self, value):
        if value and not ((value.startswith("/") and not value.startswith("//")) or value.lower().startswith(("http://", "https://"))):
            raise serializers.ValidationError("cta_link must be a site path or http(s) URL.")
        return value

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError("Nothing to update.")
        return attrs


class AdminReviewUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=["pending", "approved", "rejected"], required=False)
    user_name = serializers.CharField(max_length=150, required=False)
    text = serializers.CharField(required=False)
    rating = serializers.IntegerField(min_value=1, max_value=5, required=False)

# class ProductDetailSerializer(serializers.Serializer):
#     id = serializers.UUIDField(read_only=True)
#     title = serializers.CharField()
#     slug = serializers.SlugField()
#     description = serializers.CharField()
#     category_id = serializers.UUIDField()
#     category_name = serializers.CharField()
#     status = serializers.CharField()
#     seo_metadata = serializers.JSONField()
#     metadata = serializers.JSONField()
#     collections = serializers.ListField(child=serializers.DictField())
