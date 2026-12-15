from django.contrib import admin
from django.urls import include, path
from django.contrib.sitemaps.views import sitemap
from django.views.decorators.cache import cache_page
from django.conf import settings as _dj_settings
from rest_framework.permissions import IsAdminUser
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularSwaggerView,
    SpectacularRedocView,
)
from core.sitemaps import ProductSitemap, CategorySitemap
from core.views_health import liveness, readiness
from core.views_seo import robots_txt

sitemaps = {"products": ProductSitemap, "categories": CategorySitemap}


def _api_urlpatterns(prefix: str):
    """Build the app route set for one API prefix (legacy /api/ and /api/v1/)."""
    return [
        path(f"{prefix}auth/", include("authentication.urls")),
        path(prefix, include("users.urls")),
        path(prefix, include("categories.urls")),
        path(prefix, include("store_collections.urls")),
        path(prefix, include("products.urls")),
        path(prefix, include("product_options.urls")),
        path(prefix, include("variants.urls")),
        path(prefix, include("inventory.urls")),
        path(prefix, include("cart.urls")),
        path(prefix, include("wishlist.urls")),
        path(prefix, include("orders.urls")),
        path(prefix, include("cms.urls")),
        path(prefix, include("notifications.urls")),
        path(prefix, include("analytics.urls")),
        path(prefix, include("search.urls")),
        path(prefix, include("coupons.urls")),
        path(prefix, include("payments.urls")),
        path(prefix, include("media_libm.urls")),
        path(prefix, include("common.urls")),
        path(prefix, include("shipping.urls")),
        path(prefix, include("blog.urls")),
    ]


_docs_permissions = [IsAdminUser]

urlpatterns = [
    # Django admin is mounted in DEBUG only; production uses the custom
    # admin panel APIs (smaller attack surface, domain logic enforced).
    *([path("admin/", admin.site.urls)] if _dj_settings.DEBUG else []),
    path("health/", liveness, name="health"),
    path("ready/", readiness, name="ready"),
    path("robots.txt", robots_txt, name="robots_txt"),
    path("sitemap.xml", cache_page(3600)(sitemap), {"sitemaps": sitemaps}, name="sitemap"),
    # API schema/docs are staff-only.
    path(
        "api/schema/",
        SpectacularAPIView.as_view(permission_classes=_docs_permissions),
        name="schema",
    ),
    path(
        "api/docs/",
        SpectacularSwaggerView.as_view(
            url_name="schema", permission_classes=_docs_permissions
        ),
        name="swagger-ui",
    ),
    path(
        "api/redoc/",
        SpectacularRedocView.as_view(
            url_name="schema", permission_classes=_docs_permissions
        ),
        name="redoc",
    ),
    path(
        "api/v1/schema/",
        SpectacularAPIView.as_view(permission_classes=_docs_permissions),
        name="v1-schema",
    ),
    path(
        "api/v1/docs/",
        SpectacularSwaggerView.as_view(
            url_name="v1-schema", permission_classes=_docs_permissions
        ),
        name="v1-swagger-ui",
    ),
    path(
        "api/v1/redoc/",
        SpectacularRedocView.as_view(
            url_name="v1-schema", permission_classes=_docs_permissions
        ),
        name="v1-redoc",
    ),
    *_api_urlpatterns("api/"),
    # Versioned routes; /api/ stays as a backward-compatible alias.
    *_api_urlpatterns("api/v1/"),
]

from django.conf import settings
from django.conf.urls.static import static

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
