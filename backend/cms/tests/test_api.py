import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework.test import APIClient
from rest_framework import status
from common.tests.factories import UserFactory
from .factories import PageFactory, SiteContentFactory

User = get_user_model()


@pytest.mark.django_db
class TestPublicAPI:
    def test_get_published_page(self):
        PageFactory(slug='returns', status='published')
        client = APIClient()
        resp = client.get('/api/v1/pages/returns/')
        assert resp.status_code == 200

    def test_draft_not_found(self):
        PageFactory(slug='draft', status='draft')
        client = APIClient()
        resp = client.get('/api/v1/pages/draft/')
        assert resp.status_code == 400  # BusinessException

    def test_site_content(self):
        SiteContentFactory(key='homepage', content={'hero': 'Luxury'})
        client = APIClient()
        resp = client.get('/api/v1/site-content/homepage/')
        assert resp.status_code == 200
        assert resp.data['homepage']['hero'] == 'Luxury'


@pytest.mark.django_db
class TestAdminAPI:
    def test_create_page_as_admin(self):
        admin = UserFactory(is_staff=True, is_superuser=True)
        client = APIClient()
        client.force_authenticate(user=admin)
        resp = client.post('/api/v1/admin/cms/pages/', {
            'title': 'Privacy', 'slug': 'privacy', 'content': [{'type': 'text'}]
        })
        assert resp.status_code == 201

    def test_update_site_content(self):
        admin = UserFactory(is_staff=True, is_superuser=True)
        SiteContentFactory(key='footer', content={'links': []})
        client = APIClient()
        client.force_authenticate(user=admin)
        resp = client.patch('/api/v1/admin/cms/site-content/footer/', {
            'content': {'links': ['/about']}
        }, format='json')
        assert resp.status_code == 200
        assert resp.data['footer']['links'] == ['/about']

    def test_save_search_chips_inside_header_from_frontend(self):
        cache.delete('cms:site:header')
        admin = UserFactory(is_staff=True, is_superuser=True)
        client = APIClient()
        client.force_authenticate(user=admin)
        payload = {
            'logo_text': 'MAVI',
            'menu_items': [{'label': 'Home'}],
            'search_chips': {'items': [{'category_id': 'cat-1', 'label': 'Dresses'}]},
        }
        resp = client.post('/api/admin/cms/site-content/', {
            'key': 'header',
            'content': payload,
        }, format='json')
        assert resp.status_code == 201

        cache.delete('cms:site:header')
        public = APIClient().get('/api/site-content/header/')
        content = public.data['header']
        assert content['logo_text'] == 'MAVI'
        assert content['menu_items'] == [{'label': 'Home'}]
        assert content['search_chips']['items'][0]['category_id'] == 'cat-1'

    def test_search_chips_key_is_supported_natively(self):
        cache.delete('cms:site:search_chips')
        client = APIClient()
        public = client.get('/api/site-content/search_chips/')
        assert public.status_code == 200
        assert public.data['search_chips'] == {'items': []}

        admin = UserFactory(is_staff=True, is_superuser=True)
        client.force_authenticate(user=admin)
        resp = client.post('/api/admin/cms/site-content/', {
            'key': 'search_chips',
            'content': {'items': [{'category_id': 'cat-2', 'label': 'Shoes'}]},
        }, format='json')
        assert resp.status_code == 201
        cache.delete('cms:site:search_chips')
        public = APIClient().get('/api/site-content/search_chips/')
        assert public.data['search_chips']['items'][0]['label'] == 'Shoes'

    def test_homepage_suggested_sets_are_validated(self):
        cache.delete('cms:site:homepage')
        admin = UserFactory(is_staff=True, is_superuser=True)
        client = APIClient()
        client.force_authenticate(user=admin)

        bad = {'suggested_sets': {'enabled': True, 'sets': [
            {'id': 's1', 'name': 'Set', 'image_url': '/media_libm/a.webp',
             'items': [{'label': 'X', 'url': 'javascript:alert(1)'}]},
        ]}}
        resp = client.post('/api/admin/cms/site-content/', {'key': 'homepage', 'content': bad}, format='json')
        assert resp.status_code == 400

        good = {'suggested_sets': {'enabled': True, 'title': 'ست‌ها', 'sets': [
            {'id': 's1', 'name': 'ست اداری', 'image_url': '/media_libm/products/a.webp',
             'items': [{'label': 'شومیز', 'url': '/products/blouse'}, {'label': 'شلوار', 'url': 'https://maviposh.com/products/pants'}]},
        ]}}
        cache.delete('cms:site:homepage')
        resp = client.post('/api/admin/cms/site-content/', {'key': 'homepage', 'content': good}, format='json')
        assert resp.status_code == 201, resp.data
        cache.delete('cms:site:homepage')
        public = APIClient().get('/api/site-content/homepage/')
        assert public.status_code == 200
        assert public.data['homepage']['suggested_sets']['sets'][0]['name'] == 'ست اداری'
        cache.delete('cms:site:homepage')
