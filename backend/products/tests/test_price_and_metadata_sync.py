from unittest.mock import patch

import pytest
from django.contrib.auth import get_user_model
from django.db import DatabaseError
from rest_framework.test import APIClient

from categories.tests.factories import CategoryFactory
from common.exceptions import BusinessException
from product_options.models import OptionValue, ProductOption
from product_options.services import OptionValueService, ProductOptionService
from products.models import Product
from products.services import ProductService
from variants.models import Variant
from variants.services import VariantService

User = get_user_model()


@pytest.fixture(autouse=True)
def _locmem_cache(settings):
    settings.CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "test-price-sync",
        }
    }


def _create_product_with_variants(slug="coat-106", price=4970000):
    cat = CategoryFactory(name="کت", slug=f"{slug}-cat")
    created = ProductService().create_product(
        {
            "title": "کت خز",
            "slug": slug,
            "category_id": str(cat.id),
            "price": price,
            "status": "published",
            "metadata": {
                "weight": 250,
                "colors": [
                    {"name": "استخوانی", "hex": "#e3dac9"},
                    {"name": "قهوه‌ای", "hex": "#70543c"},
                ],
                "color": "استخوانی, قهوه‌ای",
                "size": "فری سایز",
                "material": "کت خز چرم دوزی",
                "specifications": [
                    {"label": "جنس و متریال", "value": "کت خز چرم دوزی"},
                    {"label": "رنگ‌بندی", "value": "استخوانی, قهوه‌ای"},
                    {"label": "سایزبندی", "value": "فری سایز"},
                    {"label": "برش", "value": "آزاد"},
                ],
            },
        }
    )
    product = Product.objects.get(id=created["id"])

    opt_color = ProductOption.objects.create(product=product, name="رنگ", display_order=0)
    val_c1 = OptionValue.objects.create(option=opt_color, value="استخوانی", display_order=0)
    val_c2 = OptionValue.objects.create(option=opt_color, value="قهوه‌ای", display_order=1)

    opt_size = ProductOption.objects.create(product=product, name="سایز", display_order=1)
    val_s1 = OptionValue.objects.create(option=opt_size, value="فری سایز", display_order=0)

    opt_mat = ProductOption.objects.create(product=product, name="جنس", display_order=2)
    val_m1 = OptionValue.objects.create(option=opt_mat, value="کت خز چرم دوزی", display_order=0)

    v1 = Variant.objects.create(
        product=product,
        sku=f"{slug}-V1",
        price=price,
        weight=250,
        status=Variant.Status.PUBLISHED,
        availability=Variant.Availability.IN_STOCK,
    )
    v2 = Variant.objects.create(
        product=product,
        sku=f"{slug}-V2",
        price=price,
        weight=250,
        status=Variant.Status.PUBLISHED,
        availability=Variant.Availability.IN_STOCK,
    )
    for var, c_val in ((v1, val_c1), (v2, val_c2)):
        var.variantoption_set.create(option=opt_color, option_value=c_val)
        var.variantoption_set.create(option=opt_size, option_value=val_s1)
        var.variantoption_set.create(option=opt_mat, option_value=val_m1)

    default_v = Variant.objects.get(product=product, sku__endswith="-DEFAULT")
    return product, (v1, v2), default_v, (opt_color, opt_size, opt_mat), (val_c1, val_c2, val_s1, val_m1)


@pytest.mark.django_db
class TestPriceSyncAndCachePurge:
    def test_patch_price_updates_all_active_variants_by_default(self, django_capture_on_commit_callbacks):
        product, (v1, v2), default_v, _, _ = _create_product_with_variants()
        admin = User.objects.create_superuser("09120000101", "pass")
        client = APIClient()
        client.force_authenticate(user=admin)

        with patch.object(ProductService, "_purge_product_view_caches") as mock_purge:
            with django_capture_on_commit_callbacks(execute=True):
                resp = client.patch(
                    f"/api/admin/products/{product.id}/",
                    {"price": 2200000},
                    format="json",
                )

        assert resp.status_code == 200
        for variant in (v1, v2, default_v):
            variant.refresh_from_db()
            assert int(variant.price) == 2200000
        product.refresh_from_db()
        assert product.metadata["price"] == "2200000"
        storefront_resp = client.get(f"/api/products/{product.slug}/")
        assert storefront_resp.status_code == 200
        assert int(storefront_resp.data["price"]) == 2200000
        mock_purge.assert_called_once()

    def test_patch_price_with_apply_false_preserves_real_variants(self):
        product, (v1, v2), default_v, _, _ = _create_product_with_variants()
        v1.price = 2500000
        v1.save(update_fields=["price"])
        admin = User.objects.create_superuser("09120000102", "pass")
        client = APIClient()
        client.force_authenticate(user=admin)

        resp = client.patch(
            f"/api/admin/products/{product.id}/",
            {"price": 3000000, "apply_price_to_variants": False},
            format="json",
        )
        assert resp.status_code == 200
        v1.refresh_from_db()
        v2.refresh_from_db()
        default_v.refresh_from_db()
        assert int(v1.price) == 2500000
        assert int(v2.price) == 4970000
        assert int(default_v.price) == 3000000
        product.refresh_from_db()
        assert product.metadata["price"] == "3000000"

    def test_variant_price_sync_error_propagates_and_rolls_back(self):
        product, (v1, _), _, _, _ = _create_product_with_variants()
        original_title = product.title
        with patch("variants.models.Variant.objects.filter", side_effect=DatabaseError("boom")):
            with pytest.raises(DatabaseError):
                ProductService().update_product(
                    str(product.id),
                    {"title": "Should Rollback", "price": 1500000},
                )
        product.refresh_from_db()
        v1.refresh_from_db()
        assert product.title == original_title
        assert int(v1.price) == 4970000

    def test_bulk_variant_price_endpoint_atomic_and_purges_once(
        self, django_capture_on_commit_callbacks
    ):
        product, (v1, v2), _, _, _ = _create_product_with_variants(slug="bulk-coat")
        admin = User.objects.create_superuser("09120000103", "pass")
        client = APIClient()
        client.force_authenticate(user=admin)

        with patch.object(ProductService, "_purge_product_view_caches") as mock_purge:
            with django_capture_on_commit_callbacks(execute=True):
                resp = client.post(
                    "/api/admin/variants/bulk-price/",
                    {
                        "items": [
                            {"id": str(v1.id), "price": 2500000},
                            {"id": str(v2.id), "price": 2200000},
                        ]
                    },
                    format="json",
                )

        assert resp.status_code == 200
        assert resp.data["updated_count"] == 2
        v1.refresh_from_db()
        v2.refresh_from_db()
        assert int(v1.price) == 2500000
        assert int(v2.price) == 2200000
        mock_purge.assert_called_once()

        # Missing/unknown ID rolls back entire batch.
        resp_bad = client.post(
            "/api/admin/variants/bulk-price/",
            {
                "items": [
                    {"id": str(v1.id), "price": 1000000},
                    {"id": "00000000-0000-0000-0000-000000000999", "price": 1000000},
                ]
            },
            format="json",
        )
        assert resp_bad.status_code in (400, 422)
        v1.refresh_from_db()
        assert int(v1.price) == 2500000

        # Duplicate ID rejected.
        resp_dup = client.post(
            "/api/admin/variants/bulk-price/",
            {
                "items": [
                    {"id": str(v1.id), "price": 1100000},
                    {"id": str(v1.id), "price": 1200000},
                ]
            },
            format="json",
        )
        assert resp_dup.status_code in (400, 422)

    def test_bulk_variant_price_requires_admin(self):
        resp = APIClient().post(
            "/api/admin/variants/bulk-price/",
            {"items": [{"id": "00000000-0000-0000-0000-000000000001", "price": 100}]},
            format="json",
        )
        assert resp.status_code == 401

    def test_variant_service_mutations_purge_catalog_cache(
        self, django_capture_on_commit_callbacks
    ):
        product, (v1, _), _, _, _ = _create_product_with_variants(slug="cache-var")
        svc = VariantService()

        with patch.object(ProductService, "_purge_product_view_caches") as mock_purge:
            with django_capture_on_commit_callbacks(execute=True):
                svc.update_variant(str(v1.id), {"price": 1990000})
        mock_purge.assert_called_once()

        with patch.object(ProductService, "_purge_product_view_caches") as mock_purge:
            with django_capture_on_commit_callbacks(execute=True):
                svc.delete_variant(str(v1.id))
        mock_purge.assert_called_once()


@pytest.mark.django_db
class TestOptionMetadataSync:
    def test_option_value_rename_syncs_metadata_preserves_color_hex_and_purges_cache(
        self, django_capture_on_commit_callbacks
    ):
        product, _, _, _, (_, val_c2, val_s1, _) = _create_product_with_variants(slug="opt-sync")
        svc = OptionValueService()

        with patch.object(ProductService, "_purge_product_view_caches") as mock_purge:
            with django_capture_on_commit_callbacks(execute=True):
                svc.update_value(str(val_s1.id), {"value": "فری سایز 38-44"})
        mock_purge.assert_called_once()
        product.refresh_from_db()
        assert product.metadata["size"] == "فری سایز 38-44"
        specs = {s["label"]: s["value"] for s in product.metadata["specifications"]}
        assert specs["سایزبندی"] == "فری سایز 38-44"
        assert specs["برش"] == "آزاد"

        # Color rename keeps stored hex code.
        with django_capture_on_commit_callbacks(execute=True):
            svc.update_value(str(val_c2.id), {"value": "قهوه‌ای شکلاتی"})
        product.refresh_from_db()
        assert product.metadata["color"] == "استخوانی, قهوه‌ای شکلاتی"
        assert {"name": "قهوه‌ای شکلاتی", "hex": "#70543c"} in product.metadata["colors"]

    def test_patch_product_reconciles_drifted_metadata_to_db_options(self):
        product, _, _, _, _ = _create_product_with_variants(slug="drift-coat")
        ProductService().update_product(
            str(product.id),
            {
                "metadata": {
                    "size": "فری سایز38-44",
                    "specifications": [
                        {"label": "سایزبندی", "value": "فری سایز38-44"},
                        {"label": "برش", "value": "آزاد"},
                    ],
                }
            },
        )
        product.refresh_from_db()
        assert product.metadata["size"] == "فری سایز"
        specs = {s["label"]: s["value"] for s in product.metadata["specifications"]}
        assert specs["سایزبندی"] == "فری سایز"
        assert specs["برش"] == "آزاد"

    def test_deleting_last_option_value_clears_metadata_key_and_spec(self):
        product, _, _, _, (_, _, val_s1, _) = _create_product_with_variants(slug="del-opt")
        OptionValueService().delete_value(str(val_s1.id))
        product.refresh_from_db()
        assert "size" not in product.metadata
        labels = [s["label"] for s in product.metadata.get("specifications", [])]
        assert "سایزبندی" not in labels

    def test_simple_product_without_options_keeps_freeform_metadata(self):
        cat = CategoryFactory(slug="simple-cat")
        created = ProductService().create_product(
            {
                "title": "Scarf",
                "slug": "simple-scarf",
                "category_id": str(cat.id),
                "price": 500000,
                "metadata": {"size": "تک سایز", "specifications": [{"label": "سایزبندی", "value": "تک سایز"}]},
            }
        )
        product = Product.objects.get(id=created["id"])
        ProductService().update_product(
            str(product.id),
            {"metadata": {"size": "فری سایز 200x70"}},
        )
        product.refresh_from_db()
        assert product.metadata["size"] == "فری سایز 200x70"
