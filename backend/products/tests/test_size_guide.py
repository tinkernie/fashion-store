from unittest import mock

import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError
from rest_framework.test import APIClient

from products.models import ProductSizeGuide

from .factories import ProductFactory

User = get_user_model()


def _table(version=0, *, sizes=None, measurements=None, confirm_deletions=None):
    """Valid 4x2-style guide body; override pieces per test."""
    body = {
        "version": version,
        "sizes": (
            [
                {"id": "size-xl", "label": "XL"},
                {"id": "size-s", "label": "S"},
            ]
            if sizes is None
            else sizes
        ),
        "measurements": (
            [
                {
                    "id": "measure-length",
                    "label": "قد لباس",
                    "values": {"size-xl": "72cm", "size-s": "68cm"},
                },
                {
                    "id": "measure-waist",
                    "label": "دور کمر",
                    "values": {"size-xl": "110"},
                },
            ]
            if measurements is None
            else measurements
        ),
    }
    if confirm_deletions is not None:
        body["confirm_deletions"] = confirm_deletions
    return body


def _admin_url(product):
    return f"/api/admin/products/{product.id}/size-guide/"


def _errors(resp):
    """DRF validation errors are wrapped by the project's exception handler."""
    return resp.data["error"]["errors"]


@pytest.fixture
def admin_client(db):
    admin = User.objects.create_superuser("09120000001", "pass")
    client = APIClient()
    client.force_authenticate(user=admin)
    return client


@pytest.fixture
def product(db):
    return ProductFactory(title="Trench Coat", slug="trench-coat")


@pytest.mark.django_db
class TestAdminSizeGuideAPI:
    def test_get_without_guide_returns_empty_version_zero(self, admin_client, product):
        resp = admin_client.get(_admin_url(product))
        assert resp.status_code == 200
        assert resp.data == {
            "sizes": [],
            "measurements": [],
            "version": 0,
            "updated_at": None,
        }

    def test_create_guide_from_version_zero(self, admin_client, product):
        resp = admin_client.put(_admin_url(product), _table(0), format="json")
        assert resp.status_code == 200
        assert resp.data["version"] == 1
        assert [s["label"] for s in resp.data["sizes"]] == ["XL", "S"]
        assert [m["label"] for m in resp.data["measurements"]] == ["قد لباس", "دور کمر"]
        assert resp.data["measurements"][0]["values"]["size-xl"] == "72cm"
        assert ProductSizeGuide.objects.filter(product=product).exists()

    def test_version_increases_on_every_save(self, admin_client, product):
        first = admin_client.put(_admin_url(product), _table(0), format="json")
        assert first.data["version"] == 1
        body = _table(first.data["version"])
        body["sizes"][0]["label"] = "X-Large"
        second = admin_client.put(_admin_url(product), body, format="json")
        assert second.status_code == 200
        assert second.data["version"] == 2

    def test_incomplete_guide_and_empty_cells_are_allowed(self, admin_client, product):
        body = _table(
            0,
            measurements=[
                {"id": "measure-length", "label": "قد لباس", "values": {"size-xl": "  "}},
                {"id": "measure-waist", "label": "دور کمر"},
            ],
        )
        resp = admin_client.put(_admin_url(product), body, format="json")
        assert resp.status_code == 200
        assert resp.data["measurements"][0]["values"] == {}
        assert resp.data["measurements"][1]["values"] == {}

    def test_sizes_only_then_measurements_only(self, admin_client, product):
        sizes_only = admin_client.put(
            _admin_url(product), _table(0, measurements=[]), format="json"
        )
        assert sizes_only.status_code == 200
        assert len(sizes_only.data["sizes"]) == 2
        assert sizes_only.data["measurements"] == []

        measurements_only = admin_client.put(
            _admin_url(product),
            _table(
                sizes_only.data["version"],
                sizes=[],
                measurements=[
                    {"id": "measure-length", "label": "قد لباس", "values": {}},
                ],
            ),
            format="json",
        )
        assert measurements_only.status_code == 200
        assert measurements_only.data["sizes"] == []
        assert [m["label"] for m in measurements_only.data["measurements"]] == ["قد لباس"]

    def test_rename_and_reorder_preserve_ids_values_and_order(self, admin_client, product):
        created = admin_client.put(_admin_url(product), _table(0), format="json").data
        body = {
            "version": created["version"],
            "sizes": [
                {"id": "size-s", "label": "Small"},
                {"id": "size-xl", "label": "X-Large"},
            ],
            "measurements": [
                {
                    "id": "measure-waist",
                    "label": "دور کمر (cm)",
                    "values": {"size-xl": "110"},
                },
                {
                    "id": "measure-length",
                    "label": "قد لباس",
                    "values": {"size-s": "68cm", "size-xl": "72cm"},
                },
            ],
        }
        resp = admin_client.put(_admin_url(product), body, format="json")
        assert resp.status_code == 200
        assert [s["id"] for s in resp.data["sizes"]] == ["size-s", "size-xl"]
        assert [s["label"] for s in resp.data["sizes"]] == ["Small", "X-Large"]
        assert [m["id"] for m in resp.data["measurements"]] == [
            "measure-waist",
            "measure-length",
        ]
        assert resp.data["measurements"][0]["values"] == {"size-xl": "110"}
        assert resp.data["measurements"][1]["values"] == {
            "size-s": "68cm",
            "size-xl": "72cm",
        }

    # --- validation -----------------------------------------------------

    def test_duplicate_size_ids_rejected(self, admin_client, product):
        body = _table(
            0,
            sizes=[{"id": "dup", "label": "XL"}, {"id": "dup", "label": "S"}],
        )
        resp = admin_client.put(_admin_url(product), body, format="json")
        assert resp.status_code == 400
        assert "sizes" in _errors(resp)
        assert not ProductSizeGuide.objects.exists()

    def test_duplicate_labels_rejected_case_insensitively(self, admin_client, product):
        body = _table(
            0,
            sizes=[{"id": "a", "label": "XL"}, {"id": "b", "label": " xl "}],
        )
        resp = admin_client.put(_admin_url(product), body, format="json")
        assert resp.status_code == 400
        assert "sizes" in _errors(resp)

    def test_unknown_value_key_rejected(self, admin_client, product):
        body = _table(
            0,
            measurements=[
                {"id": "m1", "label": "قد لباس", "values": {"missing-size": "50"}},
            ],
        )
        resp = admin_client.put(_admin_url(product), body, format="json")
        assert resp.status_code == 400
        assert "measurements" in _errors(resp)

    def test_cell_value_must_be_string(self, admin_client, product):
        body = _table(
            0,
            measurements=[{"id": "m1", "label": "قد لباس", "values": {"size-xl": 72}}],
        )
        resp = admin_client.put(_admin_url(product), body, format="json")
        assert resp.status_code == 400
        assert "measurements" in _errors(resp)

    def test_limits_are_enforced(self, admin_client, product):
        too_many_sizes = _table(
            0,
            sizes=[{"id": f"s{i}", "label": f"S{i}"} for i in range(13)],
        )
        resp = admin_client.put(_admin_url(product), too_many_sizes, format="json")
        assert resp.status_code == 400
        assert "sizes" in _errors(resp)

        too_long_value = _table(
            0,
            measurements=[
                {"id": "m1", "label": "قد لباس", "values": {"size-xl": "x" * 51}},
            ],
        )
        resp = admin_client.put(_admin_url(product), too_long_value, format="json")
        assert resp.status_code == 400
        assert "measurements" in _errors(resp)

    def test_missing_version_rejected(self, admin_client, product):
        body = _table(0)
        body.pop("version")
        resp = admin_client.put(_admin_url(product), body, format="json")
        assert resp.status_code == 400
        assert "version" in _errors(resp)

    # --- optimistic concurrency ----------------------------------------

    def test_stale_version_rejected_and_newer_data_kept(self, admin_client, product):
        created = admin_client.put(_admin_url(product), _table(0), format="json").data
        body = _table(created["version"])
        body["sizes"][0]["label"] = "X-Large"
        saved = admin_client.put(_admin_url(product), body, format="json")
        assert saved.status_code == 200
        assert saved.data["version"] == 2

        stale = admin_client.put(_admin_url(product), _table(created["version"]), format="json")
        assert stale.status_code == 409
        assert stale.data["code"] == "version_conflict"
        assert stale.data["expected_version"] == 1
        assert stale.data["current_version"] == 2

        current = admin_client.get(_admin_url(product)).data
        assert current["sizes"][0]["label"] == "X-Large"
        assert current["version"] == 2

    def test_stale_delete_cannot_remove_newer_data(self, admin_client, product):
        created = admin_client.put(_admin_url(product), _table(0), format="json").data
        body = _table(created["version"])
        body["sizes"][0]["label"] = "X-Large"
        admin_client.put(_admin_url(product), body, format="json")

        resp = admin_client.put(
            _admin_url(product),
            {
                "version": created["version"],
                "sizes": [],
                "measurements": [],
                "confirm_deletions": True,
            },
            format="json",
        )
        assert resp.status_code == 409
        assert resp.data["code"] == "version_conflict"
        guide = ProductSizeGuide.objects.get(product=product)
        assert guide.version == 2
        assert guide.data["sizes"][0]["label"] == "X-Large"

    def test_concurrent_creation_is_reported_as_conflict(self, admin_client, product):
        with mock.patch.object(
            ProductSizeGuide.objects, "create", side_effect=IntegrityError
        ):
            resp = admin_client.put(_admin_url(product), _table(0), format="json")
        assert resp.status_code == 409
        assert resp.data["code"] == "version_conflict"
        assert resp.data["expected_version"] == 0
        assert not ProductSizeGuide.objects.filter(product=product).exists()

    # --- deletion confirmation -----------------------------------------

    def test_removing_populated_size_requires_confirmation(self, admin_client, product):
        created = admin_client.put(_admin_url(product), _table(0), format="json").data
        body = _table(
            created["version"],
            sizes=[{"id": "size-s", "label": "S"}],
            measurements=[
                {"id": "measure-length", "label": "قد لباس", "values": {"size-s": "68cm"}},
                {"id": "measure-waist", "label": "دور کمر", "values": {}},
            ],
        )
        resp = admin_client.put(_admin_url(product), body, format="json")
        assert resp.status_code == 409
        assert resp.data["code"] == "deletion_confirmation_required"
        assert resp.data["version"] == created["version"]
        assert resp.data["removed"] == {
            "sizes": [{"label": "XL", "values_count": 2}],
            "measurements": [],
        }
        # Nothing persisted, version untouched.
        assert ProductSizeGuide.objects.get(product=product).version == created["version"]

        body["confirm_deletions"] = True
        confirmed = admin_client.put(_admin_url(product), body, format="json")
        assert confirmed.status_code == 200
        assert confirmed.data["version"] == created["version"] + 1
        assert [s["label"] for s in confirmed.data["sizes"]] == ["S"]

    def test_removing_populated_measurement_requires_confirmation(
        self, admin_client, product
    ):
        created = admin_client.put(_admin_url(product), _table(0), format="json").data
        body = _table(
            created["version"],
            measurements=[
                {"id": "measure-length", "label": "قد لباس", "values": {"size-xl": "72cm"}},
            ],
        )
        resp = admin_client.put(_admin_url(product), body, format="json")
        assert resp.status_code == 409
        assert resp.data["code"] == "deletion_confirmation_required"
        assert resp.data["removed"] == {
            "sizes": [],
            "measurements": [{"label": "دور کمر", "values_count": 1}],
        }

    def test_removing_empty_size_needs_no_confirmation(self, admin_client, product):
        body = _table(
            0,
            sizes=[
                {"id": "size-xl", "label": "XL"},
                {"id": "size-s", "label": "S"},
                {"id": "size-m", "label": "M"},
            ],
            measurements=[],
        )
        created = admin_client.put(_admin_url(product), body, format="json").data
        without_empty = _table(
            created["version"],
            sizes=[
                {"id": "size-xl", "label": "XL"},
                {"id": "size-s", "label": "S"},
            ],
            measurements=[],
        )
        resp = admin_client.put(_admin_url(product), without_empty, format="json")
        assert resp.status_code == 200
        assert [s["label"] for s in resp.data["sizes"]] == ["XL", "S"]

    def test_empty_table_removes_guide_and_resets_version(self, admin_client, product):
        created = admin_client.put(_admin_url(product), _table(0), format="json").data
        resp = admin_client.put(
            _admin_url(product),
            {
                "version": created["version"],
                "sizes": [],
                "measurements": [],
                "confirm_deletions": True,
            },
            format="json",
        )
        assert resp.status_code == 200
        assert resp.data == {
            "sizes": [],
            "measurements": [],
            "version": 0,
            "updated_at": None,
        }
        assert not ProductSizeGuide.objects.filter(product=product).exists()
        assert admin_client.get(_admin_url(product)).data["version"] == 0

    # --- access ---------------------------------------------------------

    def test_admin_auth_required(self, product):
        resp = APIClient().get(_admin_url(product))
        assert resp.status_code in (401, 403)

    def test_unknown_product_returns_404(self, admin_client):
        resp = admin_client.get(
            "/api/admin/products/00000000-0000-4000-8000-000000000000/size-guide/"
        )
        assert resp.status_code == 404


@pytest.mark.django_db
class TestPublicSizeGuide:
    def test_product_payload_embeds_guide_in_admin_order(self, admin_client, product):
        admin_client.put(_admin_url(product), _table(0), format="json")

        resp = APIClient().get(f"/api/products/{product.slug}/")
        assert resp.status_code == 200
        guide = resp.data["size_guide"]
        assert [s["label"] for s in guide["sizes"]] == ["XL", "S"]
        assert [m["label"] for m in guide["measurements"]] == ["قد لباس", "دور کمر"]
        assert guide["sizes"][0]["id"] == "size-xl"
        assert "version" not in guide
        assert guide["measurements"][0]["values"] == {
            "size-xl": "72cm",
            "size-s": "68cm",
        }

    def test_partial_guide_is_still_embedded(self, admin_client, product):
        admin_client.put(
            _admin_url(product), _table(0, measurements=[]), format="json"
        )
        resp = APIClient().get(f"/api/products/{product.slug}/")
        assert resp.status_code == 200
        assert resp.data["size_guide"] is not None
        assert resp.data["size_guide"]["measurements"] == []

    def test_no_guide_is_null_and_list_stays_lean(self, product):
        client = APIClient()
        detail = client.get(f"/api/products/{product.slug}/")
        assert detail.status_code == 200
        assert detail.data["size_guide"] is None

        listing = client.get("/api/products/")
        assert listing.status_code == 200
        assert all(item["size_guide"] is None for item in listing.data["results"])
