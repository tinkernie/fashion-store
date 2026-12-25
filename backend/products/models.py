import uuid
from django.contrib.postgres.indexes import GinIndex
from django.contrib.postgres.search import SearchVectorField
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone
from common.models import BaseModel


class Product(BaseModel):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"
        ARCHIVED = "archived", "Archived"

    title = models.CharField(max_length=300)
    # Partial uniqueness: soft-deleted rows keep their slug in history but
    # never block re-creating the same slug.
    slug = models.SlugField(db_index=True)
    description = models.TextField(blank=True)
    category = models.ForeignKey(
        "categories.Category",
        on_delete=models.PROTECT,
        related_name="products",
        db_index=True,
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
    )
    weight = models.PositiveIntegerField(
        default=1,
        help_text="Product weight in grams (used for post shipping calculations)",
    )
    # Sequential public code starting at 1 (e.g. "کد ۲۷" on Instagram).
    # Assigned automatically via pre_save (signals.py); unique protects the
    # counter. Not the PK - UUID id stays as-is.
    insta_id = models.PositiveBigIntegerField(
        unique=True,
        editable=False,
        null=False,
        help_text="Sequential public product code (auto-assigned, starts at 1)",
    )
    seo_metadata = models.JSONField(default=dict, blank=True)
    metadata = models.JSONField(default=dict, blank=True)  # extensible attributes

    # Discount fields - Toman integer precision
    discount_percent = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[
            MinValueValidator(1, message="درصد تخفیف باید حداقل ۱ درصد باشد."),
            MaxValueValidator(99, message="درصد تخفیف نمی‌تواند بیشتر از ۹۹ درصد باشد."),
        ],
        help_text="درصد تخفیف بین ۱ تا ۹۹",
    )
    discount_price = models.DecimalField(
        max_digits=12,
        decimal_places=0,
        null=True,
        blank=True,
        help_text="مبلغ پس از تخفیف به تومان (محاسبه خودکار)",
    )
    discount_expires_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="زمان پایان مهلت تخفیف (اختیاری)",
    )

    class DiscountSource(models.TextChoices):
        """Full separation between price-cut systems, per owner decision:
        'campaign' (Discount Campaigns / discount-section) and 'collection'
        (promotional discounts applied from the Collections add-products
        modal) must never mix on one product while both are active."""

        CAMPAIGN = "campaign", "Campaign"
        COLLECTION = "collection", "Collection"
        MANUAL = "manual", "Manual"

    discount_source = models.CharField(
        max_length=12,
        choices=DiscountSource.choices,
        null=True,
        blank=True,
        db_index=True,
        help_text="Which system owns the current discount (null = none)",
    )
    discount_collection_id = models.UUIDField(
        null=True,
        blank=True,
        db_index=True,
        help_text="Collection that owns the discount (reverts with it)",
    )

    @property
    def has_active_collection_discount(self) -> bool:
        if not self.is_discount_active:
            return False
        return self.discount_source == self.DiscountSource.COLLECTION

    @property
    def has_active_campaign_discount(self) -> bool:
        if not self.is_discount_active:
            return False
        return self.discount_source == self.DiscountSource.CAMPAIGN

    def clear_discount(self, update_from=None):
        """Resets every discount trace back to base pricing."""
        self.discount_percent = None
        self.discount_price = None
        self.discount_expires_at = None
        self.discount_source = None
        self.discount_collection_id = None
        if self.metadata:
            meta = dict(self.metadata)
            meta.pop("discount_percent", None)
            meta.pop("discount_price", None)
            meta.pop("discount_source", None)
            meta.pop("discount_remaining", None)
            meta.pop("discount_expires_in", None)
            self.metadata = meta
        self.save(
            update_fields=[
                "discount_percent",
                "discount_price",
                "discount_expires_at",
                "discount_source",
                "discount_collection_id",
                "metadata",
                "updated_at",
            ]
        )

    # Full-text search vector (PostgreSQL only, maintained by DB trigger).
    # Stays NULL on SQLite; search falls back to icontains there.
    search_vector = SearchVectorField(null=True, blank=True, editable=False)

    class Meta:
        db_table = "product"
        ordering = ["-created_at"]
        indexes = [
            GinIndex(fields=["search_vector"], name="product_search_gin"),
            models.Index(fields=["status", "-created_at"], name="product_status_created_idx"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["slug"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_product_slug_active",
            )
        ]

    @property
    def is_discount_active(self) -> bool:
        """Check if discount is currently active and not expired."""
        if not self.discount_percent or not self.discount_price:
            return False
        if self.discount_expires_at and self.discount_expires_at < timezone.now():
            return False
        return True

    def calculate_discount_price(self, base_price: int) -> int:
        """Server-side calculation of rounded discounted price in Tomans."""
        if not self.discount_percent:
            return base_price
        factor = (100 - self.discount_percent) / 100.0
        return int(round(base_price * factor))

    def __str__(self):
        return self.title

    def delete(self, *args, **kwargs):
        # Override for soft delete (already in BaseModel). We'll keep it.
        super().delete(*args, **kwargs)


class ProductImage(BaseModel):
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="images",
        db_index=True,
    )
    image = models.FileField(upload_to="products/%Y/%m/", max_length=500, blank=True, null=True)
    image_url = models.CharField(max_length=1000, blank=True)
    alt_text = models.CharField(max_length=500, blank=True)
    position = models.PositiveIntegerField(default=0, db_index=True)
    is_cover = models.BooleanField(default=False)

    class Meta:
        db_table = "product_image"
        ordering = ["position", "created_at"]

    def __str__(self):
        return f"Image {self.position} for {self.product.title}"

    @property
    def url(self) -> str:
        if self.image:
            try:
                return self.image.url
            except Exception:
                pass
        return self.image_url or ""


class Review(BaseModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="reviews",
        db_index=True,
    )
    user = models.ForeignKey(
        "common.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviews",
    )
    user_name = models.CharField(max_length=150, default="کاربر خریدار")
    rating = models.PositiveSmallIntegerField(default=5)
    text = models.TextField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )

    class Meta:
        db_table = "product_review"
        ordering = ["-created_at"]

    def __str__(self):
        return f"Review for {self.product.title} by {self.user_name} ({self.status})"


class ProductSizeGuide(models.Model):
    """Per-product, fully self-contained size guide.

    The whole table is one JSON document (ordered sizes = columns, ordered
    measurements = rows, sparse string cells) so the admin can save an
    incomplete guide in a single atomic write. Intentionally not linked to
    product_options/variants in any way.

    `version` is the optimistic-concurrency token: it starts at 0 (no row),
    increments on every successful save, and returns to 0 when the guide is
    emptied and the row is removed.
    """

    product = models.OneToOneField(
        Product,
        primary_key=True,
        on_delete=models.CASCADE,
        related_name="size_guide",
    )
    data = models.JSONField(default=dict, blank=True)
    version = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "product_size_guide"

    def __str__(self):
        title = getattr(self.product, "title", str(self.product_id))
        return f"Size guide for {title} (v{self.version})"


class ProductSetItem(models.Model):
    """Bidirectional link between a product and another item shown in its photo.

    Separate from RelatedProduct (related_products / complete_look). Links are
    stored in both directions as rows; ProductSetItemService keeps them in sync
    inside a transaction. Each product may have at most 8 outgoing links.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="set_items",
        db_index=True,
    )
    linked_product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="set_item_reverse_links",
        db_index=True,
    )
    sort_order = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "product_set_item"
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["product", "linked_product"],
                name="uq_product_set_item_pair",
            ),
            models.CheckConstraint(
                condition=~models.Q(product=models.F("linked_product")),
                name="ck_product_set_item_no_self",
            ),
        ]
        indexes = [
            models.Index(fields=["product", "sort_order"], name="idx_set_item_product_order"),
        ]

    def __str__(self):
        return f"{self.product_id} -> {self.linked_product_id} (#{self.sort_order})"


class RelatedProduct(models.Model):
    class RelationType(models.TextChoices):
        COMPLETE_LOOK = "complete_look", "Complete the Look"
        SUGGESTED = "suggested", "Suggested"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    source_product = models.ForeignKey(
        "products.Product",
        on_delete=models.CASCADE,
        related_name="manual_related_targets",
        help_text="The product on whose page these related items appear",
    )
    target_product = models.ForeignKey(
        "products.Product",
        on_delete=models.CASCADE,
        related_name="manual_related_sources",
        help_text="The recommended complementary product",
    )
    relation_type = models.CharField(
        max_length=20,
        choices=RelationType.choices,
        default=RelationType.COMPLETE_LOOK,
        db_index=True,
        help_text="Complete look (manual only) vs Suggested (manual+auto fallback)",
    )
    position = models.PositiveIntegerField(
        default=0,
        help_text="Ordering index (0 = first item shown)",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "products_related_product"
        ordering = ["position", "-created_at"]
        unique_together = ("source_product", "target_product", "relation_type")
        indexes = [
            models.Index(fields=["source_product", "position"]),
            models.Index(fields=["source_product", "relation_type", "position"]),
        ]

    def __str__(self):
        return f"{self.source_product.title} -> {self.target_product.title} (#{self.position}, {self.relation_type})"

