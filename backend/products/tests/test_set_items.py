import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.core.cache import cache
from rest_framework.test import APIClient

from common.tests.factories import UserFactory
from inventory.models import Inventory
from product_options.models import OptionValue, ProductOption
from products.models import ProductImage, ProductSetItem
from products.services import ProductSetItemService
from variants.models import Variant, VariantOption
from .factories import ProductFactory


@pytest.fixture(autouse=True)
def _locmem_cache(settings):
    settings.CACHES = {
        "default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}
    }
    cache.clear()
    yield
    cache.clear()


def _admin_client():
    admin = UserFactory(is_staff=True, is_superuser=True)
    client = APIClient()
    client.force_authenticate(user=admin)
    return client


def _link(source, targets):
    return ProductSetItemService().set_items(
        source,
        [
            {"product_id": str(target.id), "sort_order": index}
            for index, target in enumerate(targets)
        ],
    )


def _add_variant(product, sku, price, quantity, size_value="M"):
    option, _ = ProductOption.objects.get_or_create(product=product, name="سایز")
    value, _ = OptionValue.objects.get_or_create(option=option, value=size_value)
    variant = Variant.objects.create(
        product=product,
        sku=sku,
        price=price,
        status=Variant.Status.PUBLISHED,
        availability=Variant.Availability.IN_STOCK,
    )
    VariantOption.objects.create(
        variant=variant, option=option, option_value=value
    )
    Inventory.objects.create(
        variant=variant,
        available_quantity=quantity,
        status=(
            Inventory.Status.IN_STOCK
            if quantity > 0
            else Inventory.Status.OUT_OF_STOCK
        ),
    )
    return variant


@pytest.mark.django_db
class TestSetItemsBidirectional:
    def test_admin_create_links_both_sides_and_remove_clears_reverse(self):
        a = ProductFactory(slug="look-a")
        b = ProductFactory(slug="look-b")
        c = ProductFactory(slug="look-c")
        client = _admin_client()

        resp = client.post(
            "/api/admin/products/",
            {
                "title": "Look A",
                "slug": "look-a-new",
                "category_id": str(a.category_id),
                "set_items": [str(b.id), str(c.id)],
            },
            format="json",
        )
        assert resp.status_code == 201, resp.data
        new_id = resp.data["id"]
        assert [i["id"] for i in resp.data["set_items"]] == [str(b.id), str(c.id)]

        from products.models import Product

        source = Product.objects.get(id=new_id)
        public_a = APIClient().get(f"/api/products/{source.slug}/")
        assert public_a.status_code == 200
        assert [i["id"] for i in public_a.data["set_items"]] == [str(b.id), str(c.id)]

        public_b = APIClient().get("/api/products/look-b/")
        assert [i["id"] for i in public_b.data["set_items"]] == [str(source.id)]
        public_c = APIClient().get("/api/products/look-c/")
        assert [i["id"] for i in public_c.data["set_items"]] == [str(source.id)]

        # Removing one side removes the reverse row too.
        patch = client.patch(
            f"/api/admin/products/{new_id}/",
            {"set_items": [{"product_id": str(c.id), "sort_order": 3}]},
            format="json",
        )
        assert patch.status_code == 200
        public_b = APIClient().get("/api/products/look-b/")
        assert public_b.data["set_items"] == []
        public_a = APIClient().get(f"/api/products/{source.slug}/")
        assert [i["id"] for i in public_a.data["set_items"]] == [str(c.id)]
        assert public_a.data["set_items"][0]["sort_order"] == 3

        # Omitting set_items from a PATCH keeps the links untouched.
        title_patch = client.patch(
            f"/api/admin/products/{new_id}/", {"title": "Renamed A"}, format="json"
        )
        assert title_patch.status_code == 200
        assert [i["id"] for i in title_patch.data["set_items"]] == [str(c.id)]

        # Empty list clears all links and reverse links.
        clear = client.patch(
            f"/api/admin/products/{new_id}/", {"set_items": []}, format="json"
        )
        assert clear.status_code == 200
        assert clear.data["set_items"] == []
        public_c = APIClient().get("/api/products/look-c/")
        assert public_c.data["set_items"] == []
        assert ProductSetItem.objects.count() == 0
        assert str(a.id) not in [i["id"] for i in public_a.data["set_items"]]

    def test_reorder_preserves_reverse_sort_order(self):
        a = ProductFactory(slug="order-a")
        b = ProductFactory(slug="order-b")
        c = ProductFactory(slug="order-c")
        client = _admin_client()

        resp = client.patch(
            f"/api/admin/products/{a.id}/",
            {
                "set_items": [
                    {"product_id": str(b.id), "sort_order": 5},
                    {"product_id": str(c.id), "sort_order": 1},
                ]
            },
            format="json",
        )
        assert resp.status_code == 200
        assert [i["id"] for i in resp.data["set_items"]] == [str(c.id), str(b.id)]

        reverse_b = ProductSetItem.objects.get(product=b, linked_product=a)
        reverse_c = ProductSetItem.objects.get(product=c, linked_product=a)
        old_b_order, old_c_order = reverse_b.sort_order, reverse_c.sort_order
        assert old_b_order == 0 and old_c_order == 0

        reorder = client.patch(
            f"/api/admin/products/{a.id}/",
            {
                "set_items": [
                    {"product_id": str(b.id), "sort_order": 2},
                    {"product_id": str(c.id), "sort_order": 9},
                ]
            },
            format="json",
        )
        assert reorder.status_code == 200
        rows = list(
            ProductSetItem.objects.filter(product=a).order_by("sort_order")
        )
        assert [(str(r.linked_product_id), r.sort_order) for r in rows] == [
            (str(b.id), 2),
            (str(c.id), 9),
        ]
        reverse_b.refresh_from_db()
        reverse_c.refresh_from_db()
        assert reverse_b.sort_order == old_b_order
        assert reverse_c.sort_order == old_c_order

        public_b = APIClient().get("/api/products/order-b/")
        assert public_b.data["set_items"][0]["id"] == str(a.id)


@pytest.mark.django_db
class TestSetItemsValidation:
    def test_normal_product_returns_empty_list(self):
        product = ProductFactory(slug="plain-product")
        resp = APIClient().get(f"/api/products/{product.slug}/")
        assert resp.status_code == 200
        assert resp.data["set_items"] == []

    def test_self_link_and_duplicate_rejected(self):
        a = ProductFactory(slug="self-a")
        b = ProductFactory(slug="self-b")
        client = _admin_client()

        self_resp = client.patch(
            f"/api/admin/products/{a.id}/",
            {"set_items": [str(a.id)]},
            format="json",
        )
        assert self_resp.status_code == 400
        assert ProductSetItem.objects.filter(product=a).count() == 0

        dup_resp = client.patch(
            f"/api/admin/products/{a.id}/",
            {"set_items": [str(b.id), str(b.id)]},
            format="json",
        )
        assert dup_resp.status_code == 400
        assert ProductSetItem.objects.count() == 0

    def test_max_eight_enforced_on_source(self):
        a = ProductFactory(slug="max-source")
        targets = [ProductFactory(slug=f"max-target-{i}") for i in range(9)]
        client = _admin_client()
        resp = client.patch(
            f"/api/admin/products/{a.id}/",
            {"set_items": [str(t.id) for t in targets]},
            format="json",
        )
        assert resp.status_code == 400
        assert ProductSetItem.objects.count() == 0

    def test_max_eight_enforced_on_reverse_target(self):
        target = ProductFactory(slug="full-target")
        others = [ProductFactory(slug=f"full-other-{i}") for i in range(8)]
        _link(target, others)
        assert ProductSetItem.objects.filter(product=target).count() == 8

        source = ProductFactory(slug="max-reverse-source")
        client = _admin_client()
        resp = client.patch(
            f"/api/admin/products/{source.id}/",
            {"set_items": [str(target.id)]},
            format="json",
        )
        assert resp.status_code == 400
        assert "maximum" in str(resp.data).lower()
        assert ProductSetItem.objects.filter(product=source).count() == 0
        assert ProductSetItem.objects.filter(product=target).count() == 8
        assert not ProductSetItem.objects.filter(
            product=source, linked_product=target
        ).exists()

    def test_create_with_full_reverse_target_rolls_back_product(self):
        from products.models import Product

        full = ProductFactory(slug="create-full-target")
        others = [ProductFactory(slug=f"create-full-other-{i}") for i in range(8)]
        _link(full, others)
        before_total = Product.all_objects.count()
        client = _admin_client()

        resp = client.post(
            "/api/admin/products/",
            {
                "title": "Should Roll Back",
                "slug": "rollback-create-product",
                "category_id": str(full.category_id),
                "set_items": [str(full.id)],
            },
            format="json",
        )
        assert resp.status_code == 400
        assert Product.all_objects.count() == before_total
        assert not Product.all_objects.filter(slug="rollback-create-product").exists()
        assert not Variant.objects.filter(sku="rollback-create-product-DEFAULT").exists()
        assert not ProductSetItem.objects.filter(
            product__slug="rollback-create-product"
        ).exists()
        assert not ProductSetItem.objects.filter(
            linked_product__slug="rollback-create-product"
        ).exists()

    def test_update_with_full_reverse_target_rolls_back_fields(self):
        full = ProductFactory(slug="update-full-target")
        others = [ProductFactory(slug=f"update-full-other-{i}") for i in range(8)]
        _link(full, others)
        source = ProductFactory(slug="update-rollback-source", title="Original Title")
        client = _admin_client()

        resp = client.patch(
            f"/api/admin/products/{source.id}/",
            {"title": "Changed Title", "set_items": [str(full.id)]},
            format="json",
        )
        assert resp.status_code == 400
        source.refresh_from_db()
        assert source.title == "Original Title"
        assert not ProductSetItem.objects.filter(product=source).exists()

    def test_unpublished_and_soft_deleted_linked_products_are_hidden(self):
        source = ProductFactory(slug="hide-source")
        draft = ProductFactory(slug="hide-draft", status="draft")
        deleted = ProductFactory(slug="hide-deleted", status="published")
        visible = ProductFactory(slug="hide-visible", status="published")
        _link(source, [draft, deleted, visible])
        deleted.delete()

        resp = APIClient().get("/api/products/hide-source/")
        assert resp.status_code == 200
        assert [i["id"] for i in resp.data["set_items"]] == [str(visible.id)]


@pytest.mark.django_db
class TestSetItemsPublicData:
    def _build_linked_product(self):
        linked = ProductFactory(
            slug="linked-item",
            title="Linked Skirt",
            status="published",
            discount_percent=10,
            discount_price=900,
        )
        ProductImage.objects.create(
            product=linked,
            image_url="https://cdn.example.com/skirt.jpg",
            is_cover=True,
            position=0,
        )
        _add_variant(linked, "SKIRT-M", 1000, 5, size_value="M")
        out_of_stock = _add_variant(linked, "SKIRT-L", 1000, 0, size_value="L")
        # Draft variants must not be exposed for add-to-cart.
        Variant.objects.create(
            product=linked,
            sku="SKIRT-DRAFT",
            price=1000,
            status=Variant.Status.DRAFT,
        )
        return linked, out_of_stock

    def test_variants_stock_and_options_returned_for_add_to_cart(self):
        source = ProductFactory(slug="look-source")
        linked, out_of_stock = self._build_linked_product()
        _link(source, [linked])

        resp = APIClient().get("/api/products/look-source/")
        assert resp.status_code == 200
        items = resp.data["set_items"]
        assert len(items) == 1
        item = items[0]
        assert item["id"] == str(linked.id)
        assert item["name"] == "Linked Skirt"
        assert item["slug"] == "linked-item"
        assert item["main_image"] == "https://cdn.example.com/skirt.jpg"
        assert item["thumbnail"] == "https://cdn.example.com/skirt.jpg"
        assert item["price"] == 1000
        assert item["discount_price"] == 900
        assert item["in_stock"] is True

        variants = {v["sku"]: v for v in item["variants"]}
        assert set(variants) == {"SKIRT-M", "SKIRT-L"}
        assert "SKIRT-DRAFT" not in variants
        assert variants["SKIRT-M"]["id"] == str(
            Variant.objects.get(sku="SKIRT-M").id
        )
        assert variants["SKIRT-M"]["price"] == 1000
        assert variants["SKIRT-M"]["discount_price"] == 900
        assert variants["SKIRT-M"]["available_quantity"] == 5
        assert variants["SKIRT-M"]["in_stock"] is True
        assert variants["SKIRT-M"]["options"][0]["option_name"] == "سایز"
        assert variants["SKIRT-M"]["options"][0]["value"] == "M"
        assert variants["SKIRT-L"]["id"] == str(out_of_stock.id)
        assert variants["SKIRT-L"]["available_quantity"] == 0
        assert variants["SKIRT-L"]["in_stock"] is False

        # The variant id works with the cart add-to-cart endpoint contract.
        from cart.serializers import CartAddItemSerializer

        serializer = CartAddItemSerializer(
            data={"variant_id": variants["SKIRT-M"]["id"], "quantity": 1}
        )
        assert serializer.is_valid(), serializer.errors

    def test_no_n_plus_one_with_eight_linked_items(self):
        source = ProductFactory(slug="query-source")
        linked_products = []
        for index in range(8):
            product = ProductFactory(slug=f"query-linked-{index}")
            _add_variant(product, f"QL-{index}-M", 500 + index, 3)
            ProductImage.objects.create(
                product=product,
                image_url=f"https://cdn.example.com/{index}.jpg",
                is_cover=True,
            )
            linked_products.append(product)

        _link(source, linked_products[:1])
        client = APIClient()

        with CaptureQueriesContext(connection) as one_item_queries:
            resp = client.get("/api/products/query-source/")
            assert resp.status_code == 200
            assert len(resp.data["set_items"]) == 1

        _link(source, linked_products)
        with CaptureQueriesContext(connection) as eight_item_queries:
            resp = client.get("/api/products/query-source/")
            assert resp.status_code == 200
            assert len(resp.data["set_items"]) == 8
            assert all(len(item["variants"]) == 1 for item in resp.data["set_items"])

        assert len(eight_item_queries) == len(one_item_queries)
