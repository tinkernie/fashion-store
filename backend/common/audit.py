"""Signal-based admin audit trail for selected domain models."""

from django.db.models.signals import post_delete, post_save, pre_delete, pre_save

from core.context import get_current_request

AUDITED_MODELS = {
    "common.user",
    "orders.order",
    "payments.payment",
    "coupons.coupon",
    "products.product",
}
_SENSITIVE_FIELDS = {
    "password",
    "salt",
    "code_hash",
    "token",
    "refresh",
    "access",
    "card_pan",
    "authorization",
}


def _current_admin():
    request = get_current_request()
    if request is None:
        return None
    try:
        user = getattr(request, "user", None)
        if user is not None and user.is_authenticated and (
            getattr(user, "is_staff", False) or getattr(user, "is_superuser", False)
        ):
            return user
    except Exception:
        return None
    return None


def _safe_value(field_name, value):
    if field_name in _SENSITIVE_FIELDS or any(
        part in field_name for part in ("password", "token", "secret", "card_pan")
    ):
        return "[REDACTED]"
    if value is None:
        return None
    text = str(value)
    return text[:500]


def _snapshot(instance):
    data = {}
    for field in instance._meta.concrete_fields:
        if field.primary_key:
            continue
        try:
            value = getattr(instance, field.name)
        except Exception:
            continue
        if hasattr(value, "pk"):
            value = value.pk
        data[field.name] = value
    return data


def _pre_save(sender, instance, raw=False, **kwargs):
    if raw or sender._meta.label_lower not in AUDITED_MODELS:
        return
    if instance._state.adding:
        instance._audit_old = None
    else:
        old = sender._base_manager.filter(pk=instance.pk).first()
        instance._audit_old = _snapshot(old) if old else None


def _post_save(sender, instance, created=False, raw=False, **kwargs):
    if raw or sender._meta.label_lower not in AUDITED_MODELS:
        return
    actor = getattr(instance, "_audit_actor", None) or _current_admin()
    if actor is None:
        return
    from .models import AuditLog

    label = sender._meta.label_lower
    if created:
        changes = {
            field: _safe_value(field, value)
            for field, value in _snapshot(instance).items()
        }
        AuditLog.objects.create(
            actor=actor,
            action="create",
            model_name=label,
            object_id=str(instance.pk),
            changes=changes,
        )
        return

    old = getattr(instance, "_audit_old", None)
    if old is None:
        return
    new = _snapshot(instance)
    changes = {}
    for field, value in new.items():
        if field in ("updated_at",):
            continue
        if old.get(field) != value:
            changes[field] = {
                "old": _safe_value(field, old.get(field)),
                "new": _safe_value(field, value),
            }
    if changes:
        AuditLog.objects.create(
            actor=actor,
            action="update",
            model_name=label,
            object_id=str(instance.pk),
            changes=changes,
        )


def _pre_delete(sender, instance, **kwargs):
    if sender._meta.label_lower not in AUDITED_MODELS:
        return
    instance._audit_delete_old = _snapshot(instance)


def _post_delete(sender, instance, **kwargs):
    if sender._meta.label_lower not in AUDITED_MODELS:
        return
    actor = getattr(instance, "_audit_actor", None) or _current_admin()
    if actor is None:
        return
    from .models import AuditLog

    AuditLog.objects.create(
        actor=actor,
        action="delete",
        model_name=sender._meta.label_lower,
        object_id=str(instance.pk),
        changes={
            field: _safe_value(field, value)
            for field, value in getattr(instance, "_audit_delete_old", {}).items()
        },
    )


def connect_audit_signals() -> None:
    pre_save.connect(_pre_save, dispatch_uid="common.audit.pre_save")
    post_save.connect(_post_save, dispatch_uid="common.audit.post_save")
    pre_delete.connect(_pre_delete, dispatch_uid="common.audit.pre_delete")
    post_delete.connect(_post_delete, dispatch_uid="common.audit.post_delete")
