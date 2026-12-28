import pytest
from rest_framework.test import APIClient
from rest_framework import status
from django.contrib.auth import get_user_model
from .factories import ProductFactory
from categories.tests.factories import CategoryFactory
from common.tests.factories import UserFactory

User = get_user_model()


@pytest.mark.django_db
class TestPublicAPI:
    def test_list_published_products(self):
        cat = CategoryFactory(name="Women", slug="women")
        ProductFactory(title="Dress", slug="dress", category=cat, status="published")
        client = APIClient()
        resp = client.get("/api/products/")
        assert resp.status_code == 200
        assert len(resp.data["results"]) >= 1

    def test_filter_by_category(self):
        cat1 = CategoryFactory(slug="shirts")
        cat2 = CategoryFactory(slug="pants")
        ProductFactory(category=cat1, status="published")
        ProductFactory(category=cat2, status="published")
        client = APIClient()
        resp = client.get("/api/products/?category=shirts")
        assert len(resp.data["results"]) == 1

    def test_retrieve_by_slug(self):
        product = ProductFactory(
            title="Nice Jacket", slug="nice-jacket", status="published"
        )
        client = APIClient()
        resp = client.get(f"/api/products/{product.slug}/")
        assert resp.status_code == 200
        assert resp.data["title"] == "Nice Jacket"

    def test_has_discount_newest_page_size_contract(self):
        cat = CategoryFactory(slug="deal-cat")
        discounted = ProductFactory(
            category=cat, status="published", discount_percent=20, discount_price=800,
            metadata={"price": "1000"},
        )
        ProductFactory(category=cat, status="published")
        client = APIClient()
        resp = client.get("/api/products/", {
            "has_discount": "true",
            "ordering": "newest",
            "page_size": "6",
        })
        assert resp.status_code == 200
        assert len(resp.data["results"]) <= 6
        ids = [str(p["id"]) for p in resp.data["results"]]
        assert str(discounted.id) in ids

    def test_pdp_returns_metadata_colors(self):
        product = ProductFactory(
            slug="color-swatch-product",
            status="published",
            metadata={"colors": [{"name": "زرشکی", "hex": "#800020"}]},
        )
        resp = APIClient().get(f"/api/products/{product.slug}/")
        assert resp.status_code == 200
        assert resp.data["metadata"]["colors"][0] == {"name": "زرشکی", "hex": "#800020"}


@pytest.mark.django_db
class TestAdminAPI:
    def test_create_product_as_admin(self):
        admin = User.objects.create_superuser("09121111111", "pass")
        cat = CategoryFactory(name="Accessories", slug="accessories")
        client = APIClient()
        client.force_authenticate(user=admin)
        resp = client.post(
            "/api/admin/products/",
            {
                "title": "Belt",
                "slug": "belt",
                "category_id": str(cat.id),
            },
        )
        assert resp.status_code == 201

    def test_unauthorized(self):
        client = APIClient()
        resp = client.post(
            "/api/admin/products/",
            {"title": "Belt", "slug": "belt", "category_id": "some-id"},
        )
        assert resp.status_code == 401

    def test_admin_deep_link_get_and_color_metadata_create(self):
        admin = UserFactory(is_staff=True, is_superuser=True)
        cat = CategoryFactory(name="Colors", slug="colors")
        client = APIClient()
        client.force_authenticate(user=admin)
        resp = client.post(
            "/api/admin/products/",
            {
                "title": "Swatch Shirt",
                "slug": "swatch-shirt",
                "category_id": str(cat.id),
                "price": 1000,
                "discount_percent": 20,
                "discount_price": 800,
                "metadata": {"color": "زرشکی", "colors": [{"name": "زرشکی", "hex": "#800020"}]},
            },
            format="json",
        )
        assert resp.status_code == 201
        product_id = resp.data["id"]
        detail = client.get(f"/api/admin/products/{product_id}/")
        assert detail.status_code == 200
        assert detail.data["metadata"]["colors"] == [{"name": "زرشکی", "hex": "#800020"}]
        assert detail.data["discount_percent"] == 20
        assert int(detail.data["discount_price"]) == 800

    def test_patch_product_reorders_images(self):
        admin = User.objects.create_superuser("09122222222", "pass")
        cat = CategoryFactory(name="Shoes", slug="shoes")
        client = APIClient()
        client.force_authenticate(user=admin)

        # Create product with initial images
        create_resp = client.post(
            "/api/admin/products/",
            {
                "title": "Leather Boots",
                "slug": "leather-boots",
                "category_id": str(cat.id),
                "images": ["https://cdn.example.com/boot-front.jpg", "https://cdn.example.com/boot-side.jpg"],
            },
            format="json",
        )
        assert create_resp.status_code == 201
        prod_id = create_resp.data["id"]

        from products.models import Product
        prod = Product.objects.get(id=prod_id)
        assert prod.images.filter(is_cover=True).first().image_url == "https://cdn.example.com/boot-front.jpg"

        # Patch product with reordered images (side image becomes featured at index 0)
        patch_resp = client.patch(
            f"/api/admin/products/{prod_id}/",
            {
                "images": ["https://cdn.example.com/boot-side.jpg", "https://cdn.example.com/boot-front.jpg"],
                "image_url": "https://cdn.example.com/boot-side.jpg",
            },
            format="json",
        )
        assert patch_resp.status_code == 200

        prod.refresh_from_db()
        cover_after = prod.images.filter(is_cover=True).first()
        assert cover_after is not None
        assert cover_after.image_url == "https://cdn.example.com/boot-side.jpg"
        ordered_urls = list(prod.images.order_by("position").values_list("image_url", flat=True))
        assert ordered_urls == ["https://cdn.example.com/boot-side.jpg", "https://cdn.example.com/boot-front.jpg"]


@pytest.mark.django_db
class TestProductImageUpload:
    def test_upload_produces_webp_url_stored_as_product_cover(self, settings, tmp_path):
        from io import BytesIO
        from django.core.files.uploadedfile import SimpleUploadedFile
        from PIL import Image

        settings.MEDIA_ROOT = tmp_path
        admin = User.objects.create_superuser("09123333333", "pass")
        cat = CategoryFactory(name="Shoes", slug="shoes")
        client = APIClient()
        client.force_authenticate(user=admin)

        buf = BytesIO()
        Image.new("RGB", (900, 1200), "red").save(buf, "JPEG")
        upload = SimpleUploadedFile("uncropped.jpg", buf.getvalue(), content_type="image/jpeg")
        up = client.post("/api/admin/media_libm/upload/", {"file": upload}, format="multipart")
        assert up.status_code == 201, up.data
        url = up.data["image_url"]
        assert url.endswith(".webp")

        resp = client.post(
            "/api/admin/products/",
            {"title": "Boots", "slug": "boots-upload", "category_id": str(cat.id), "images": [url], "image_url": url},
            format="json",
        )
        assert resp.status_code == 201, resp.data
        assert resp.data["images"][0]["url"] == url

        detail = APIClient().get("/api/products/boots-upload/")
        assert detail.status_code == 200
        assert detail.data["imageUrl"] == url
