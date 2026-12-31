import os
import sys
from pathlib import Path
from datetime import timedelta
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent

_env_file = BASE_DIR / ".env"
if _env_file.exists():
    try:
        with open(_env_file, encoding="utf-8") as _f:
            for _line in _f:
                _line = _line.strip()
                if _line and not _line.startswith("#") and "=" in _line:
                    _k, _v = _line.split("=", 1)
                    os.environ.setdefault(_k.strip(), _v.strip())
    except Exception:
        pass


def _env_bool(name, default=False):
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    return raw.lower() in ("true", "1", "yes", "on")


def _env_list(name, default=""):
    raw = os.environ.get(name, "").strip()
    if not raw:
        return [part.strip() for part in default.split(",") if part.strip()]
    return [part.strip() for part in raw.split(",") if part.strip()]


DEBUG = _env_bool("DEBUG", False)

_SECRET_KEY = os.environ.get("SECRET_KEY", "").strip()
if not _SECRET_KEY and not DEBUG:
    raise ImproperlyConfigured(
        "SECRET_KEY is required in production (DEBUG=False). "
        "Set it in the server-side .env, e.g. openssl rand -base64 60."
    )
SECRET_KEY = _SECRET_KEY or "dev-only-insecure-key"
SECRET_KEY_FALLBACKS = _env_list("SECRET_KEY_FALLBACKS")

_HOSTS = _env_list("ALLOWED_HOSTS")
if not _HOSTS and not DEBUG:
    raise ImproperlyConfigured(
        "ALLOWED_HOSTS is required in production (DEBUG=False)."
    )
ALLOWED_HOSTS = _HOSTS or ["127.0.0.1", "localhost", "testserver", "*"]

# CORS Configuration
CORS_ALLOW_ALL_ORIGINS = _env_bool("CORS_ALLOW_ALL_ORIGINS", False)
CORS_ALLOW_CREDENTIALS = True
CORS_EXPOSE_HEADERS = ["Content-Disposition", "X-Label-Rows"]
CORS_ALLOWED_ORIGINS = _env_list(
    "CORS_ALLOWED_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001",
)

# CORS safety: credentialed wildcard CORS is never valid.
if CORS_ALLOW_ALL_ORIGINS and CORS_ALLOW_CREDENTIALS:
    raise ImproperlyConfigured(
        "CORS_ALLOW_ALL_ORIGINS cannot be True while CORS_ALLOW_CREDENTIALS is True."
    )

# Security flags - production values arrive via .env (see .env.example)
SECURE_SSL_REDIRECT = _env_bool("SECURE_SSL_REDIRECT", False)
SECURE_HSTS_SECONDS = int(os.environ.get("SECURE_HSTS_SECONDS", "0") or 0)
SECURE_HSTS_INCLUDE_SUBDOMAINS = _env_bool(
    "SECURE_HSTS_INCLUDE_SUBDOMAINS", False
)
SESSION_COOKIE_SECURE = _env_bool("SESSION_COOKIE_SECURE", False)
CSRF_COOKIE_SECURE = _env_bool("CSRF_COOKIE_SECURE", False)
CSRF_TRUSTED_ORIGINS = [
    origin for origin in _env_list("CSRF_TRUSTED_ORIGINS")
    if origin.startswith(("http://", "https://"))
]
if _env_bool("SECURE_PROXY_SSL_HEADER", SECURE_SSL_REDIRECT):
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
else:
    SECURE_PROXY_SSL_HEADER = None

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.sitemaps",
    "django.contrib.postgres",
    # Third party
    "rest_framework",
    "rest_framework_simplejwt",
    "django_filters",
    "drf_spectacular",
    "corsheaders",
    "rest_framework_simplejwt.token_blacklist",
    "django_celery_beat",
    "mptt",
    # Domain apps
    "common",
    "core",
    "authentication",
    "users",
    "categories",
    "store_collections",
    "products",
    "product_options",
    "variants",
    "inventory",
    "cart",
    "wishlist",
    "orders",
    "payments",
    "cms",
    "notifications",
    "analytics",
    "search",
    "shipping",
    "coupons",
    "media_libm",
    "blog",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "core.middleware.SecurityHeadersMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "core.middleware.AuditLogMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

# Production database is PostgreSQL (env-driven). SQLite only for quick local
# fallback via DB_ENGINE=sqlite (e.g. CI without postgres) — never in production.
_DB_ENGINE = os.environ.get("DB_ENGINE", "postgres").strip().lower()
if _DB_ENGINE == "sqlite":
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
            "OPTIONS": {
                # Wait up to 20s on locked tables (e.g. concurrent cart
                # merge reads/writes) instead of raising immediately.
                "timeout": 20,
            },
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": os.environ.get("POSTGRES_DB", "luxe_db"),
            "USER": os.environ.get("POSTGRES_USER", "luxe_user"),
            "PASSWORD": os.environ.get("POSTGRES_PASSWORD", ""),
            "HOST": os.environ.get("POSTGRES_HOST", "127.0.0.1"),
            "PORT": os.environ.get("POSTGRES_PORT", "5432"),
            "CONN_MAX_AGE": int(os.environ.get("POSTGRES_CONN_MAX_AGE", "60")),
            "CONN_HEALTH_CHECKS": True,
            "OPTIONS": {
                "options": (
                    "-c timezone=UTC -c statement_timeout="
                    + str(int(os.environ.get("DB_STATEMENT_TIMEOUT_MS", "15000")))
                ),
                **(
                    {"sslmode": os.environ["DB_SSLMODE"]}
                    if os.environ.get("DB_SSLMODE")
                    else {}
                ),
            },
            "TEST": {"NAME": os.environ.get("POSTGRES_TEST_DB", "test_luxe_db")},
        }
    }

AUTH_USER_MODEL = "common.User"  # custom user prepared for full RBAC
AUTHENTICATION_BACKENDS = ["django.contrib.auth.backends.ModelBackend"]

# JWT - long-lived for OTP (2-day browser-close survival via 30d refresh)
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=60),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "CHECK_REVOKE_TOKEN": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

# Password hashing: Argon2 first, PBKDF2 kept for existing hashes.
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher",
    "django.contrib.auth.hashers.ScryptPasswordHasher",
]

# DRF
REST_FRAMEWORK = {
    # Disabled: a ?format=<name> query param otherwise hijacks content
    # negotiation platform-wide and 404s unknown formats (e.g. ?format=csv
    # broke even unrelated list endpoints). Format suffixes in the path
    # (.json/.api) keep working; query params are now ordinary params.
    "URL_FORMAT_OVERRIDE": None,
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "core.authentication.ResilientJWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
    "DEFAULT_PAGINATION_CLASS": "core.pagination.StandardPagination",
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "EXCEPTION_HANDLER": "core.exceptions.custom_exception_handler",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}

REST_FRAMEWORK.update({
    "DEFAULT_THROTTLE_CLASSES": [
        # Exempts direct loopback safe reads (Next.js SSR) from the anonymous
        # limit; writes and X-Forwarded-For traffic stay throttled.
        "core.throttling.SSRSafeAnonRateThrottle",
        # Authenticated-only; anonymous traffic is governed by the anon scopes
        # alone (DRF's plain UserRateThrottle would key it by IP and apply the
        # 2,000/hour "user" rate on top of "catalog_read").
        "core.throttling.SSRSafeUserRateThrottle",
    ],
    # Exactly one reverse proxy (Nginx) sits in front of Django. Trusting one
    # X-Forwarded-For hop lets the throttle key on the real client address
    # without letting clients spoof it.
    "NUM_PROXIES": 1,
    "DEFAULT_THROTTLE_RATES": {
        "anon": "500/hour",
        # Public catalog reads (products/categories/collections/search) are
        # hit on every page view and by SSR; auth/cart/checkout/order/payment
        # keep the stricter "anon" scope.
        "catalog_read": "3000/hour",
        "user": "2000/hour",
        "auth": "30/minute",
        "payment": "60/minute",
        "payment_callback": "120/minute",
        "payment_callback_authority": "10/minute",
        "analytics": "120/minute",
    },
})

# --- Payments / Zarinpal PG v4 ---
# Sandbox host is safe for development; set ZARINPAL_SANDBOX=false on the server.
ZARINPAL_MERCHANT_ID = os.environ.get("ZARINPAL_MERCHANT_ID", "")
ZARINPAL_SANDBOX = os.environ.get(
    "ZARINPAL_SANDBOX", "True" if DEBUG else "False"
).lower() in ("true", "1", "yes")
ZARINPAL_CURRENCY = os.environ.get("ZARINPAL_CURRENCY", "IRT")
# Frontend route the browser lands on after the gateway return (backend 302).
ZARINPAL_RETURN_PATH = os.environ.get("ZARINPAL_RETURN_PATH", "/payment-result")
PAYMENT_CALLBACK_AUTHORITY_RATE = int(os.environ.get("PAYMENT_CALLBACK_AUTHORITY_RATE", "10"))
CIRCUIT_BREAKER_FAILURE_THRESHOLD = int(os.environ.get("CIRCUIT_BREAKER_FAILURE_THRESHOLD", "5"))
CIRCUIT_BREAKER_RECOVERY_SECONDS = int(os.environ.get("CIRCUIT_BREAKER_RECOVERY_SECONDS", "60"))



SPECTACULAR_SETTINGS = {
    "TITLE": "My COSLIKE-Shop API",
    "DESCRIPTION": "API Documentation",
    "VERSION": "1.0.0",
}

# --- Redis & Cache (django-redis) ---
# Use Redis for cache (related products, product lists, category tree), sessions, and locks.
# Separate DBs: 0=broker, 1=cache/sessions/locks to avoid Celery eviction.
REDIS_URL = os.environ.get("REDIS_URL", "redis://127.0.0.1:6379/1")
CACHES = {
    "default": {
        "BACKEND": "django_redis.cache.RedisCache",
        "LOCATION": os.environ.get("CACHE_REDIS_URL", REDIS_URL),
        "OPTIONS": {
            "CLIENT_CLASS": "django_redis.client.DefaultClient",
            "SOCKET_CONNECT_TIMEOUT": 2,
            "SOCKET_TIMEOUT": 2,
            "IGNORE_EXCEPTIONS": True,  # fall back to DB on Redis down
        },
        "KEY_PREFIX": "luxe",
        "TIMEOUT": 3600,  # 1h default for related/filters
    }
}
# Throttling uses a non-swallowing alias so Redis errors fail closed.
CACHES["throttle"] = {
    **CACHES["default"],
    "OPTIONS": {**CACHES["default"]["OPTIONS"], "IGNORE_EXCEPTIONS": False},
}
# Sessions via cache (faster than DB, shared across workers)
SESSION_ENGINE = "django.contrib.sessions.backends.cache"
SESSION_CACHE_ALIAS = "default"

# Celery — Redis as broker, env-driven for 12-factor config
# CELERY_BROKER_URL / CELERY_RESULT_BACKEND default to local Redis; override via .env in production.
# CELERY_TASK_ALWAYS_EAGER=True runs tasks synchronously (no worker needed) — useful for tests/CI.
# Set CELERY_TASK_ALWAYS_EAGER=False (or unset) when running real workers.
CELERY_BROKER_URL = os.environ.get("CELERY_BROKER_URL", "redis://127.0.0.1:6379/0")
CELERY_RESULT_BACKEND = os.environ.get("CELERY_RESULT_BACKEND", "redis://127.0.0.1:6379/0")
CELERY_BROKER_TRANSPORT_OPTIONS = {"visibility_timeout": 3600}  # Redis: ack timeout
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TIMEZONE = "UTC"
CELERY_ENABLE_UTC = True
_CELERY_EAGER = os.environ.get(
    "CELERY_TASK_ALWAYS_EAGER", "True" if DEBUG else "False"
).lower() in (
    "true",
    "1",
    "yes",
)
CELERY_TASK_ALWAYS_EAGER = _CELERY_EAGER
# Eager propagation is independent: tests want it on (fail fast inline), but
# eager-propagating a background task failure (e.g. a provider outage) would
# break the request that merely queued it — e.g. payment callbacks. Keep
# restoration responsibility inside the task's own retry/error handling.
PYTEST_CURRENT_TEST = "pytest" in sys.modules
_celery_propagates = os.environ.get(
    "CELERY_TASK_EAGER_PROPAGATES",
    "True" if PYTEST_CURRENT_TEST else "False",
).lower() in ("true", "1", "yes")
CELERY_TASK_EAGER_PROPAGATES = _celery_propagates
# Beat persistence: DatabaseScheduler reads from django_celery_beat_periodictask table.
# app.conf.beat_schedule in config/celery.py is the bootstrap definition — on first
# migrate it should be synced to DB (via migration or admin). DB is source of truth
# at runtime; keep beat_schedule in code as fallback/bootstrap.
CELERY_BEAT_SCHEDULER = "django_celery_beat.schedulers:DatabaseScheduler"

# --- Hardening (ISSUE-04) ---
CELERY_TASK_ACKS_LATE = True
CELERY_WORKER_PREFETCH_MULTIPLIER = 1
CELERY_TASK_TIME_LIMIT = 300
CELERY_TASK_SOFT_TIME_LIMIT = 240
CELERY_RESULT_EXPIRES = 3600
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
CELERY_TASK_TRACK_STARTED = True
CELERY_TASK_REJECT_ON_WORKER_LOST = True

# --- Queue routing (SMS-only, email removed) ---
CELERY_TASK_ROUTES = {
    "authentication.tasks.*": {"queue": "sms"},
    "notifications.tasks.send_sms": {"queue": "sms"},
    "notifications.tasks.send_otp_sms": {"queue": "sms"},
    "notifications.tasks.*": {"queue": "sms"},
    "inventory.tasks.*": {"queue": "inventory"},
    "media_libm.tasks.*": {"queue": "media"},
}
CELERY_TASK_DEFAULT_QUEUE = "default"
# Celery worker optimization (non-auth)
CELERY_WORKER_MAX_TASKS_PER_CHILD = 1000
CELERY_TASK_COMPRESSION = "gzip"


# Security
# No-op since Django 3.0 / removed from browsers; kept explicit, do not rely on it.
SECURE_BROWSER_XSS_FILTER = False
# Always on: never let a browser MIME-sniff a JSON/API response into HTML or SVG.
SECURE_CONTENT_TYPE_NOSNIFF = True
# Preload only makes sense while HSTS itself is live (see SECURE_HSTS_SECONDS).
SECURE_HSTS_PRELOAD = _env_bool("SECURE_HSTS_PRELOAD", SECURE_HSTS_SECONDS > 0)
SECURE_REFERRER_POLICY = "same-origin"
DEFAULT_CHARSET = "utf-8"
from corsheaders.defaults import default_headers

CORS_ALLOW_HEADERS = list(default_headers) + [
    "x-cart-session-key",
    "idempotency-key",
]

# Internationalization
LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

# Static / Media
STATIC_URL = "static/"
STATIC_ROOT = Path(os.environ.get("STATIC_ROOT", BASE_DIR / "staticfiles"))
STATICFILES_DIRS = [BASE_DIR / "static"]
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"
    },
}
MEDIA_URL = "/media_libm/"
MEDIA_ROOT = BASE_DIR / "media"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
# Cache headers for product/category APIs (CDN friendly)
CACHE_MIDDLEWARE_SECONDS = 300
import logging as _logging

_settings_logger = _logging.getLogger(__name__)

# Observability - Sentry (optional, set SENTRY_DSN env to enable)
SENTRY_DSN = os.environ.get("SENTRY_DSN", "")
if SENTRY_DSN:
    try:
        import sentry_sdk
        from sentry_sdk.integrations.django import DjangoIntegration
        sentry_sdk.init(dsn=SENTRY_DSN, integrations=[DjangoIntegration()], traces_sample_rate=0.1, send_default_pii=False)
    except Exception:
        _settings_logger.warning("Sentry initialization failed", exc_info=True)
elif not DEBUG:
    _settings_logger.warning("SENTRY_DSN is empty while DEBUG=False; error monitoring is disabled")

_HANDLER_FORMATTER = "simple" if DEBUG else "json"
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {
        "request_id": {"()": "core.middleware.RequestIDFilter"},
    },
    "formatters": {
        "json": {"()": "core.logging.JSONFormatter"},
        "simple": {"format": "%(levelname)s %(name)s %(request_id)s %(message)s"},
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": _HANDLER_FORMATTER,
            "filters": ["request_id"],
        },
        "access": {
            "class": "logging.StreamHandler",
            "formatter": _HANDLER_FORMATTER,
            "filters": ["request_id"],
        },
    },
    "loggers": {
        "audit": {"handlers": ["console"], "level": "INFO", "propagate": False},
        "access": {"handlers": ["access"], "level": "INFO", "propagate": False},
        "django.request": {"handlers": ["console"], "level": "WARNING", "propagate": False},
        "celery": {"handlers": ["console"], "level": "INFO", "propagate": False},
    },
    "root": {"handlers": ["console"], "level": "INFO"},
}

# Media persistence: local disk in dev, S3 when USE_S3=True (redeploys wipe local disk)
USE_S3 = os.environ.get("USE_S3", "False").lower() in ("true", "1", "yes")
if USE_S3:
    STORAGES["default"] = {"BACKEND": "storages.backends.s3boto3.S3Boto3Storage"}
    AWS_ACCESS_KEY_ID = os.environ["AWS_ACCESS_KEY_ID"]
    AWS_SECRET_ACCESS_KEY = os.environ["AWS_SECRET_ACCESS_KEY"]
    AWS_STORAGE_BUCKET_NAME = os.environ["AWS_STORAGE_BUCKET_NAME"]
    AWS_S3_REGION_NAME = os.environ.get("AWS_S3_REGION_NAME", "us-east-1")
    AWS_S3_FILE_OVERWRITE = False
    # Default ACL stays private/bucket-controlled; no public-read default.
    AWS_DEFAULT_ACL = os.environ.get("AWS_DEFAULT_ACL") or None
    AWS_S3_CUSTOM_DOMAIN = os.environ.get("AWS_S3_CUSTOM_DOMAIN", "") or None

DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "noreply@luxe.com")
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3000")

# Optional shared secret for the SSR throttle bypass (defense in depth). When
# set, direct loopback reads must also send X-Internal-SSR-Secret to skip the
# anonymous throttle; when empty, direct loopback reads are exempt as-is.
INTERNAL_SSR_SECRET = os.environ.get("INTERNAL_SSR_SECRET", "")

# --- Email (env-switched) ---
# DEBUG=True -> console backend (dev/tests). Production must set EMAIL_BACKEND via env.
# Supported: console | smtp | sendgrid | ses
_EMAIL_BACKEND_CHOICE = os.environ.get("EMAIL_BACKEND", "")
if _EMAIL_BACKEND_CHOICE:
    EMAIL_BACKEND = _EMAIL_BACKEND_CHOICE
else:
    EMAIL_BACKEND = (
        "django.core.mail.backends.console.EmailBackend"
        if DEBUG
        else "django.core.mail.backends.smtp.EmailBackend"
    )
EMAIL_HOST = os.environ.get("EMAIL_HOST", "smtp.sendgrid.net")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
EMAIL_USE_TLS = os.environ.get("EMAIL_USE_TLS", "True").lower() in ("true", "1", "yes")
EMAIL_USE_SSL = os.environ.get("EMAIL_USE_SSL", "False").lower() in ("true", "1", "yes")
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
EMAIL_TIMEOUT = int(os.environ.get("EMAIL_TIMEOUT", "10"))
# SendGrid / SES API keys (optional, for API-based backends)
SENDGRID_API_KEY = os.environ.get("SENDGRID_API_KEY", "")
AWS_SES_REGION = os.environ.get("AWS_SES_REGION", "us-east-1")

# --- SMS (sms.ir) - email system fully replaced ---
SMS_IR_API_KEY = os.environ.get("SMS_IR_API_KEY", os.environ.get("KAVENEGAR_API_KEY", ""))
SMS_IR_LINE_NUMBER = os.environ.get("SMS_IR_LINE_NUMBER", os.environ.get("SMS_SENDER", "300021152280"))
SMS_IR_OTP_TEMPLATE_ID = int(os.environ.get("SMS_IR_OTP_TEMPLATE_ID", "919633"))
# Per-purpose sms.ir workspace templates (owner-provided production IDs).
# LOGIN is combined with signup by owner decision (one shared "login code"
# template). Fallback for unmapped purposes stays SMS_IR_OTP_TEMPLATE_ID.
SMS_IR_TEMPLATE_SIGNUP = int(os.environ.get("SMS_IR_TEMPLATE_SIGNUP", "875605"))
SMS_IR_TEMPLATE_RESET = int(os.environ.get("SMS_IR_TEMPLATE_RESET", "120372"))
SMS_IR_OTP_PARAM = os.environ.get("SMS_IR_OTP_PARAM", "Code")
SMS_ENABLED = bool(SMS_IR_API_KEY)
OTP_LENGTH = int(os.environ.get("OTP_LENGTH", "5"))
OTP_EXPIRY_SECONDS = int(os.environ.get("OTP_EXPIRY_SECONDS", "360"))
OTP_RESEND_SECONDS = int(os.environ.get("OTP_RESEND_SECONDS", "120"))
OTP_MAX_ATTEMPTS = int(os.environ.get("OTP_MAX_ATTEMPTS", "5"))
# Per-account password login lockout (cache-backed, independent of IP throttle).
LOGIN_MAX_FAILED_ATTEMPTS = int(os.environ.get("LOGIN_MAX_FAILED_ATTEMPTS", "5"))
LOGIN_LOCKOUT_SECONDS = int(os.environ.get("LOGIN_LOCKOUT_SECONDS", "900"))
# Admin quick user creation: shared initial password for in-person customers.
# Override in .env if the owner ever wants a different initial password.
QUICK_CREATE_PASSWORD = os.environ.get("QUICK_CREATE_PASSWORD", "12345")
# Owner notification target for paid-order SMS (template 551115)
ORDER_OWNER_PHONE = os.environ.get("ORDER_OWNER_PHONE", "09199547931")
# Workspace templates (owner-purchased): customer purchase confirmation +
# owner new-order alert, sent on the PAID transition.
SMS_IR_TEMPLATE_ORDER_CONFIRMED = int(os.environ.get("SMS_IR_TEMPLATE_ORDER_CONFIRMED", "321934"))
SMS_IR_TEMPLATE_OWNER_NEW_ORDER = int(os.environ.get("SMS_IR_TEMPLATE_OWNER_NEW_ORDER", "551115"))
# Optional approved sms.ir service/verify template for back-in-stock alerts.
# When 0/unset, notify_stock_alerts falls back to /v1/send/bulk with clean full-URL copy.
SMS_IR_TEMPLATE_BACK_IN_STOCK = int(os.environ.get("SMS_IR_TEMPLATE_BACK_IN_STOCK", "0") or 0)
SMS_IR_BACK_IN_STOCK_PRODUCT_PARAM = os.environ.get("SMS_IR_BACK_IN_STOCK_PRODUCT_PARAM", "PRODUCT")
SMS_IR_BACK_IN_STOCK_URL_PARAM = os.environ.get("SMS_IR_BACK_IN_STOCK_URL_PARAM", "URL")
# Frontend should be https in production
if not DEBUG and FRONTEND_URL.startswith("http://"):

    import warnings

    warnings.warn("FRONTEND_URL should use https:// in production", RuntimeWarning)

# Fail closed in production for insecure host/TLS configuration unless explicitly
# overridden for a controlled environment (ALLOW_INSECURE_PRODUCTION=True).
ALLOW_INSECURE_PRODUCTION = _env_bool("ALLOW_INSECURE_PRODUCTION", False)
if not DEBUG and not ALLOW_INSECURE_PRODUCTION:
    _production_errors = []
    if "*" in ALLOWED_HOSTS:
        _production_errors.append("ALLOWED_HOSTS must not contain '*'")
    if not SECURE_SSL_REDIRECT:
        _production_errors.append("SECURE_SSL_REDIRECT must be True")
    if SECURE_HSTS_SECONDS <= 0:
        _production_errors.append("SECURE_HSTS_SECONDS must be greater than 0")
    if not SESSION_COOKIE_SECURE:
        _production_errors.append("SESSION_COOKIE_SECURE must be True")
    if not CSRF_COOKIE_SECURE:
        _production_errors.append("CSRF_COOKIE_SECURE must be True")
    if _production_errors:
        raise ImproperlyConfigured(
            "Insecure production configuration: " + "; ".join(_production_errors)
        )

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]
