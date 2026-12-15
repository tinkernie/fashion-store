import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from common.tests.factories import UserFactory
from orders.tests.factories import OrderFactory, OrderItemFactory


@pytest.mark.django_db
def test_order_retrieve_query_count_does_not_grow_with_items():
    user = UserFactory()
    client = APIClient()
    client.force_authenticate(user=user)

    one = OrderFactory(user=user, shipping_address={"full_name": "A", "phone": "0912"})
    OrderItemFactory(order=one)
    with CaptureQueriesContext(connection) as one_queries:
        resp = client.get(f"/api/v1/orders/{one.order_number}/")
    assert resp.status_code == 200
    assert len(resp.data["items"]) == 1

    many = OrderFactory(user=user, shipping_address={"full_name": "B", "phone": "0912"})
    for _ in range(4):
        OrderItemFactory(order=many)
    with CaptureQueriesContext(connection) as many_queries:
        resp = client.get(f"/api/v1/orders/{many.order_number}/")
    assert resp.status_code == 200
    assert len(resp.data["items"]) == 4
    assert len(many_queries) == len(one_queries)
