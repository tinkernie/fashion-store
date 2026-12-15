"""Lightweight DB-backed feature flags with cache reads."""

from django.core.cache import cache

from .models import FeatureFlag

CACHE_PREFIX = "feature_flag:"
CACHE_TTL = 300


def _cache_key(key: str) -> str:
    return f"{CACHE_PREFIX}{key}"


def is_feature_enabled(key: str, default: bool = False) -> bool:
    try:
        cached = cache.get(_cache_key(key))
        if cached is not None:
            return bool(cached)
    except Exception:
        pass
    try:
        value = (
            FeatureFlag.objects.filter(key=key)
            .values_list("is_enabled", flat=True)
            .first()
        )
    except Exception:
        return default
    if value is None:
        return default
    try:
        cache.set(_cache_key(key), bool(value), CACHE_TTL)
    except Exception:
        pass
    return bool(value)


def set_feature_flag(key: str, enabled: bool, description: str = None):
    defaults = {"is_enabled": bool(enabled)}
    if description is not None:
        defaults["description"] = description
    flag, _created = FeatureFlag.objects.update_or_create(key=key, defaults=defaults)
    try:
        cache.set(_cache_key(key), bool(enabled), CACHE_TTL)
    except Exception:
        pass
    return flag


def clear_feature_flag_cache(key: str = None) -> None:
    try:
        if key is None:
            # Preserve other cache entries; known keys are deleted individually.
            for known in FeatureFlag.objects.values_list("key", flat=True):
                cache.delete(_cache_key(known))
        else:
            cache.delete(_cache_key(key))
    except Exception:
        pass


is_enabled = is_feature_enabled
