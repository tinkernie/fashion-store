"""Small cache-backed circuit breaker for outbound providers."""

from django.conf import settings
from django.core.cache import caches


class CircuitBreakerOpen(Exception):
    """Raised when the breaker is open and calls are blocked."""


def _breaker_cache():
    try:
        return caches[getattr(settings, "CIRCUIT_BREAKER_CACHE_ALIAS", "throttle")]
    except Exception:
        return caches["default"]


class CircuitBreaker:
    def __init__(self, name: str, failure_threshold: int = None, recovery_seconds: int = None):
        self.name = name
        self.failure_threshold = int(
            failure_threshold
            if failure_threshold is not None
            else getattr(settings, "CIRCUIT_BREAKER_FAILURE_THRESHOLD", 5)
        )
        self.recovery_seconds = int(
            recovery_seconds
            if recovery_seconds is not None
            else getattr(settings, "CIRCUIT_BREAKER_RECOVERY_SECONDS", 60)
        )

    @property
    def _fail_key(self):
        return f"circuit:{self.name}:failures"

    @property
    def _open_key(self):
        return f"circuit:{self.name}:open"

    def is_open(self) -> bool:
        try:
            return bool(_breaker_cache().get(self._open_key))
        except Exception:
            return False

    def record_success(self) -> None:
        try:
            cache = _breaker_cache()
            cache.delete(self._fail_key)
            cache.delete(self._open_key)
        except Exception:
            pass

    def record_failure(self) -> None:
        try:
            cache = _breaker_cache()
            failures = int(cache.get(self._fail_key, 0) or 0) + 1
            if failures >= self.failure_threshold:
                cache.set(self._open_key, 1, self.recovery_seconds)
                cache.delete(self._fail_key)
            else:
                cache.set(self._fail_key, failures, self.recovery_seconds * 2)
        except Exception:
            pass

    def reset(self) -> None:
        self.record_success()

    def call(self, func, *args, **kwargs):
        if self.is_open():
            raise CircuitBreakerOpen(f"{self.name} circuit is open")
        try:
            result = func(*args, **kwargs)
        except Exception:
            self.record_failure()
            raise
        self.record_success()
        return result
