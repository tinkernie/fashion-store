# config/celery.py — Celery app + Beat schedule (Redis broker)
import os
from celery import Celery
from celery.schedules import crontab
from celery.signals import before_task_publish, task_postrun, task_prerun

from core.context import get_request_id, reset_request_id, set_request_id

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("config")
# Reads CELERY_* from django.conf.settings (namespace=CELERY)
# e.g. CELERY_BROKER_URL, CELERY_RESULT_BACKEND, CELERY_TASK_ALWAYS_EAGER
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()


@before_task_publish.connect
def attach_request_id_to_headers(headers=None, **kwargs):
    """Carry the HTTP request correlation id into the Celery task message."""
    if headers is not None:
        headers["request_id"] = get_request_id()


@task_prerun.connect
def restore_request_id_for_task(task=None, **kwargs):
    request = getattr(task, "request", None)
    headers = getattr(request, "headers", None) or {}
    request_id = headers.get("request_id") if isinstance(headers, dict) else None
    if not request_id:
        request_id = getattr(request, "request_id", None) or getattr(
            request, "correlation_id", None
        )
    token = set_request_id(request_id or "-")
    if task is not None:
        task._request_id_token = token


@task_postrun.connect
def reset_request_id_for_task(task=None, **kwargs):
    token = getattr(task, "_request_id_token", None) if task is not None else None
    if token is not None:
        try:
            reset_request_id(token)
        except Exception:
            pass
        task._request_id_token = None

# Beat Schedule — two required periodic tasks (spec):
# 1) expire_reservations_task / release_expired_reservations — every 5 min
# 2) cleanup_expired_tokens — every 24h (deletes tokens >48h old)
# NOTE (ISSUE-02): When CELERY_BEAT_SCHEDULER=DatabaseScheduler, this dict is the
# bootstrap/fallback. At runtime the DB table django_celery_beat_periodictask is
# source of truth. After first migrate, create PeriodicTask rows via admin or data
# migration, or run beat with --scheduler django_celery_beat.schedulers:DatabaseScheduler
# to sync. Keeping the dict ensures eager/CI and non-DB scheduler still work.
app.conf.beat_schedule = {
    "expire-reservations-every-5-minutes": {
        "task": "inventory.tasks.expire_reservations_task",
        "schedule": crontab(minute="*/5"),
    },
    "cleanup-expired-otps-every-24-hours": {
        "task": "authentication.tasks.cleanup_expired_otps",
        "schedule": crontab(hour=2, minute=0),
    },
    "cleanup-stale-stock-alerts-daily": {
        "task": "notifications.tasks.cleanup_stale_stock_alerts",
        "schedule": crontab(hour=3, minute=0),
    },
    "cleanup-expired-discounts-hourly": {
        "task": "products.tasks.cleanup_expired_discounts",
        "schedule": crontab(minute=15),
    },
}
# Note: inventory.tasks.release_expired_reservations is an alias for
# expire_reservations_task (same service call) — available for manual .delay()
# without an extra beat entry to avoid double-execution every 5 min.


