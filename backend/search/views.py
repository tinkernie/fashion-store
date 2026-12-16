from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from core.throttling import CatalogReadAnonRateThrottle, SSRSafeUserRateThrottle
from .services import SearchService
from .serializers import SearchSerializer


class SearchViewSet(viewsets.GenericViewSet):
    permission_classes = [AllowAny]
    serializer_class = SearchSerializer
    throttle_classes = [CatalogReadAnonRateThrottle, SSRSafeUserRateThrottle]

    def list(self, request):
        return self.products(request)

    @action(detail=False, methods=['get'], serializer_class=SearchSerializer)
    def products(self, request):
        serializer = self.get_serializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        # Build filters dict from validated data
        data = serializer.validated_data
        filters = {}
        if data.get('category'):
            filters['category_slug'] = data['category']
        if data.get('collection'):
            filters['collection_slug'] = data['collection']
        if data.get('min_price') or data.get('max_price'):
            filters['min_price'] = data.get('min_price')
            filters['max_price'] = data.get('max_price')
        if data.get('options'):
            filters['options'] = data['options']
        if data.get('exclude_discounted'):
            filters['exclude_discounted'] = data['exclude_discounted']
        if data.get('has_discount') not in (None, ''):
            filters['has_discount'] = data.get('has_discount')
        if 'in_stock' in data:
            filters['in_stock'] = data['in_stock']
        if data.get('size') not in (None, ''):
            filters['size'] = data['size']
        if data.get('code') not in (None, ''):
            filters['code'] = data['code']

        service = SearchService()
        result = service.search(
            query=data.get('q'),
            filters=filters,
            sort=data.get('sort'),
            page=data.get('page', 1),
            page_size=data.get('page_size', 20),
        )
        return Response(result)
