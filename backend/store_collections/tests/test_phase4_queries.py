import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from inventory.models import Inventory
from products.tests.factories import ProductFactory
from store_collections.models import CollectionProduct
from store_collections.tests.factories import CollectionFactory
from variants.tests.factories import VariantFactory


def _add_products(collection, count):
    products = []
    for index in range(count):
        product = ProductFactory(
            metadata={"image_url": f"https://cdn.example.com/{index}.jpg"}
        )
        variant = VariantFactory(product=product, price=100000)
        Inventory.objects.create(variant=variant, available_quantity=5)
        CollectionProduct.objects.create(
            collection=collection, product=product, position=index
        )
        products.append(product)
    return products


@pytest.mark.django_db
def test_collection_products_query_count_does_not_grow_with_items():
    client = APIClient()
    one = CollectionFactory()
    _add_products(one, 1)
    with CaptureQueriesContext(connection) as one_queries:
        resp = client.get(f"/api/v1/collections/{one.slug}/")
    assert resp.status_code == 200
    assert len(resp.data["products"]) == 1

    several = CollectionFactory()
    _add_products(several, 4)
    with CaptureQueriesContext(connection) as several_queries:
        resp = client.get(f"/api/v1/collections/{several.slug}/")
    assert resp.status_code == 200
    assert len(resp.data["products"]) == 4
    # Query count stays flat as product count grows (allow one warm-up query).
    assert len(several_queries) <= len(one_queries) + 1
