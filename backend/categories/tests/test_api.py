from io import BytesIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.cache import cache
from PIL import Image
from rest_framework.test import APIClient
from rest_framework import status
from .factories import CategoryFactory
from common.tests.factories import UserFactory


def _png_upload(name="category.png"):
    buf = BytesIO()
    Image.new("RGB", (20, 20), "red").save(buf, "PNG")
    return SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")


@pytest.mark.django_db
class TestPublicAPI:
    def test_tree_endpoint(self):
        parent = CategoryFactory(name="Women", slug="women")
        child = CategoryFactory(name="Dresses", slug="dresses", parent=parent)
        client = APIClient()
        resp = client.get("/api/v1/categories/")
        assert resp.status_code == 200
        # Check nested structure
        data = resp.data
        assert len(data) == 1
        assert data[0]["name"] == "Women"
        assert len(data[0]["children"]) == 1
        assert data[0]["children"][0]["name"] == "Dresses"

    def test_retrieve_by_slug(self):
        cat = CategoryFactory(name="Women", slug="women")
        client = APIClient()
        resp = client.get("/api/v1/categories/women/")
        assert resp.status_code == 200
        assert resp.data["name"] == "Women"


@pytest.mark.django_db
class TestAdminAPI:
    def test_create_category_as_admin(self):
        admin = UserFactory(is_staff=True, is_superuser=True)
        client = APIClient()
        client.force_authenticate(user=admin)
        resp = client.post("/api/v1/admin/categories/", {"name": "New", "slug": "new"})
        assert resp.status_code == 201

    def test_create_as_anonymous_fails(self):
        client = APIClient()
        resp = client.post("/api/v1/admin/categories/", {"name": "New", "slug": "new"})
        assert resp.status_code == 401

    def test_admin_create_category_with_image_and_seo_returns_public_image(self):
        cache.delete("categories:active_tree")
        admin = UserFactory(is_staff=True, is_superuser=True)
        client = APIClient()
        client.force_authenticate(user=admin)
        resp = client.post(
            "/api/admin/categories/",
            {
                "name": "With Image",
                "slug": "with-image",
                "seo_metadata": '{"meta_title":"Category SEO"}',
                "image": _png_upload(),
            },
            format="multipart",
        )
        assert resp.status_code == 201
        assert resp.data["image"]
        assert resp.data["seo_metadata"]["meta_title"] == "Category SEO"

        public = APIClient().get("/api/categories/")
        assert public.status_code == 200
        node = next(c for c in public.data if c["slug"] == "with-image")
        assert node["image"]
        assert node["meta_title"] == "Category SEO"

    def test_admin_patch_category_image_and_seo_metadata(self):
        cache.delete("categories:active_tree")
        admin = UserFactory(is_staff=True, is_superuser=True)
        cat = CategoryFactory(slug="patch-category")
        client = APIClient()
        client.force_authenticate(user=admin)
        resp = client.patch(
            f"/api/admin/categories/{cat.id}/",
            {
                "name": "Patched",
                "seo_metadata": '{"meta_title":"Patched SEO"}',
                "image": _png_upload("patched.png"),
            },
            format="multipart",
        )
        assert resp.status_code == 200
        cat.refresh_from_db()
        assert cat.name == "Patched"
        assert cat.seo_metadata.get("meta_title") == "Patched SEO"
        assert cat.image.name

        listed = client.get("/api/admin/categories/")
        item = next(c for c in listed.data if c["id"] == str(cat.id))
        assert item["image"]
        assert item["seo_metadata"]["meta_title"] == "Patched SEO"

    def test_admin_patch_category_accepts_unicode_slug_and_cropped_webp(self, settings, tmp_path):
        settings.MEDIA_ROOT = tmp_path
        cache.delete("categories:active_tree")
        admin = UserFactory(is_staff=True, is_superuser=True)
        cat = CategoryFactory(name="بارانی", slug="barani")
        client = APIClient()
        client.force_authenticate(user=admin)
        buf = BytesIO()
        Image.new("RGB", (600, 800), "blue").save(buf, "WEBP")
        cropped = SimpleUploadedFile("cropped.webp", buf.getvalue(), content_type="image/webp")
        resp = client.patch(
            f"/api/admin/categories/{cat.id}/",
            {"name": "بارانی", "slug": "بارانی", "image": cropped},
            format="multipart",
        )
        assert resp.status_code == 200, resp.data
        cat.refresh_from_db()
        assert cat.slug == "بارانی"
        assert cat.image.name.endswith(".webp")

    def test_admin_patch_category_names_extensionless_blob(self, settings, tmp_path):
        settings.MEDIA_ROOT = tmp_path
        admin = UserFactory(is_staff=True, is_superuser=True)
        cat = CategoryFactory(slug="blob-cat")
        client = APIClient()
        client.force_authenticate(user=admin)
        buf = BytesIO()
        Image.new("RGB", (64, 64), "green").save(buf, "PNG")
        blob = SimpleUploadedFile("blob", buf.getvalue(), content_type="image/png")
        resp = client.patch(
            f"/api/admin/categories/{cat.id}/",
            {"image": blob},
            format="multipart",
        )
        assert resp.status_code == 200, resp.data

    def test_admin_patch_category_keeps_slug_when_blank(self):
        admin = UserFactory(is_staff=True, is_superuser=True)
        cat = CategoryFactory(slug="keep-me")
        client = APIClient()
        client.force_authenticate(user=admin)
        resp = client.patch(
            f"/api/admin/categories/{cat.id}/",
            {"name": "Renamed", "slug": ""},
            format="json",
        )
        assert resp.status_code == 200
        cat.refresh_from_db()
        assert cat.slug == "keep-me"

    def test_admin_create_category_without_slug_generates_one(self):
        admin = UserFactory(is_staff=True, is_superuser=True)
        client = APIClient()
        client.force_authenticate(user=admin)
        resp = client.post("/api/admin/categories/", {"name": "بارانی زمستانی"}, format="json")
        assert resp.status_code == 201, resp.data
        assert resp.data["slug"]
