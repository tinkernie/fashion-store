import pytest
from rest_framework.test import APIClient
from rest_framework import status
from inventory.models import Inventory
from product_options.tests.factories import OptionValueFactory, ProductOptionFactory
from products.tests.factories import ProductFactory
from variants.tests.factories import VariantFactory

@pytest.mark.django_db
class TestSearchAPI:
    def test_search_endpoint(self):
        ProductFactory(title='Silk Blouse', status='published')
        client = APIClient()
        resp = client.get('/api/v1/search/products/?q=blouse')
        assert resp.status_code == 200
        assert len(resp.data['products']) == 1

    def test_filter_and_sort(self):
        p1 = ProductFactory(title='A', status='published')
        v1 = VariantFactory(product=p1, price=10, status='published')
        p2 = ProductFactory(title='B', status='published')
        v2 = VariantFactory(product=p2, price=20, status='published')
        client = APIClient()
        resp = client.get('/api/v1/search/products/?sort=price_asc')
        assert resp.data['products'][0]['price'] == '10.00'

    def test_in_stock_filter(self):
        in_stock = ProductFactory(title='In Stock Tee', status='published')
        v_in = VariantFactory(product=in_stock, status='published')
        Inventory.objects.create(variant=v_in, available_quantity=5)

        out_of_stock = ProductFactory(title='Out of Stock Tee', status='published')
        v_out = VariantFactory(product=out_of_stock, status='published')
        Inventory.objects.create(variant=v_out, available_quantity=0)

        no_inventory = ProductFactory(title='No Inventory Tee', status='published')
        VariantFactory(product=no_inventory, status='published')

        client = APIClient()
        resp = client.get('/api/v1/search/products/?in_stock=true')
        assert resp.status_code == 200
        titles = {p['title'] for p in resp.data['products']}
        assert titles == {'In Stock Tee'}

        resp = client.get('/api/v1/search/products/?in_stock=false')
        assert resp.status_code == 200
        titles = {p['title'] for p in resp.data['products']}
        assert titles == {'Out of Stock Tee', 'No Inventory Tee'}

    def test_size_filter(self):
        medium = ProductFactory(title='Medium Shirt', status='published')
        option_m = ProductOptionFactory(product=medium, name='Size')
        value_m = OptionValueFactory(option=option_m, value='M')
        VariantFactory(
            product=medium,
            status='published',
            option_values=[{'option': option_m, 'value': value_m}],
        )

        large = ProductFactory(title='Large Shirt', status='published')
        option_l = ProductOptionFactory(product=large, name='سایز')
        value_l = OptionValueFactory(option=option_l, value='L')
        VariantFactory(
            product=large,
            status='published',
            option_values=[{'option': option_l, 'value': value_l}],
        )

        client = APIClient()
        resp = client.get('/api/v1/search/products/?size=M')
        assert resp.status_code == 200
        titles = {p['title'] for p in resp.data['products']}
        assert titles == {'Medium Shirt'}

        resp = client.get('/api/v1/search/products/?size=M,L')
        assert resp.status_code == 200
        titles = {p['title'] for p in resp.data['products']}
        assert titles == {'Medium Shirt', 'Large Shirt'}

    def test_code_filter_matches_insta_id_sku_and_barcode(self):
        by_insta = ProductFactory(
            title='Insta Product', status='published', insta_id=9876
        )
        VariantFactory(product=by_insta, sku='BY-INSTA-1')

        by_sku = ProductFactory(title='SKU Product', status='published')
        VariantFactory(product=by_sku, sku='SKU-LOOKUP-42')

        by_barcode = ProductFactory(title='Barcode Product', status='published')
        VariantFactory(
            product=by_barcode,
            sku='BC-1',
            barcode='2000000000017',
        )

        client = APIClient()
        for code, expected in [
            ('9876', 'Insta Product'),
            ('SKU-LOOKUP-42', 'SKU Product'),
            ('2000000000017', 'Barcode Product'),
        ]:
            resp = client.get('/api/v1/search/products/', {'code': code})
            assert resp.status_code == 200
            titles = {p['title'] for p in resp.data['products']}
            assert titles == {expected}
