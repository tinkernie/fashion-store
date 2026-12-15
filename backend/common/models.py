import uuid
from django.conf import settings
from django.db import models
from django.utils import timezone


class UUIDPrimaryKeyMixin(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    class Meta:
        abstract = True


class TimestampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class SoftDeleteManager(models.Manager):
    def get_queryset(self):
        return super().get_queryset().filter(deleted_at__isnull=True)


class SoftDeleteModel(models.Model):
    deleted_at = models.DateTimeField(null=True, blank=True, db_index=True)
    objects = SoftDeleteManager()
    all_objects = models.Manager()  # includes deleted

    class Meta:
        abstract = True

    def delete(self, using=None, keep_parents=False):
        self.deleted_at = timezone.now()
        self.save(update_fields=["deleted_at", "updated_at"])

    def hard_delete(self):
        super().delete()


class BaseModel(UUIDPrimaryKeyMixin, TimestampedModel, SoftDeleteModel):
    """Ultimate base for all domain entities."""

    class Meta:
        abstract = True


from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.utils import timezone

from django.core.validators import RegexValidator

from .managers import UserAllObjectsManager, UserManager

phone_validator = RegexValidator(
    regex=r"^09\d{9}$",
    message="Phone number must be Iranian mobile like 09123456789.",
)


class User(BaseModel, AbstractBaseUser, PermissionsMixin):

    objects = UserManager()
    all_objects = UserAllObjectsManager()  # M4: includes soft-deleted

    phone_number = models.CharField(
        max_length=15, unique=True, db_index=True, validators=[phone_validator],
        null=True, blank=True,  # temporary for email->SMS migration of existing rows
    )
    email = models.EmailField(
        max_length=255,
        null=True,
        blank=True,
        db_index=True,
        help_text="User email address (optional, added post-signup via profile).",
    )
    first_name = models.CharField(max_length=150, blank=True)
    last_name = models.CharField(max_length=150, blank=True)
    # Solar Hijri (Jalali) birth date, stored natively as three ints so the
    # Iranian `YYYY/MM/DD` display needs no conversion library. Null = unset.
    birth_year = models.PositiveIntegerField(null=True, blank=True)
    birth_month = models.PositiveSmallIntegerField(null=True, blank=True)
    birth_day = models.PositiveSmallIntegerField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(default=timezone.now)

    USERNAME_FIELD = "phone_number"
    REQUIRED_FIELDS = []

    class Meta:
        constraints = [
            models.UniqueConstraint(
                "phone_number",
                name="unique_phone_number",
                condition=models.Q(deleted_at__isnull=True),
                violation_error_message="A user with this phone already exists.",
            ),
            models.UniqueConstraint(
                "email",
                name="unique_user_email_non_null",
                condition=models.Q(deleted_at__isnull=True)
                & models.Q(email__isnull=False)
                & ~models.Q(email=""),
                violation_error_message="A user with this email address already exists.",
            ),
        ]

    def __str__(self):
        return self.phone_number


class AuditLog(UUIDPrimaryKeyMixin, models.Model):
    """Append-only record of admin mutations on sensitive domain models."""

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
    )
    action = models.CharField(max_length=16)
    model_name = models.CharField(max_length=100, db_index=True)
    object_id = models.CharField(max_length=64, db_index=True)
    changes = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "audit_log"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["model_name", "object_id"], name="audit_model_object_idx"),
        ]

    def __str__(self):
        return f"{self.action} {self.model_name}#{self.object_id}"


class FeatureFlag(models.Model):
    """Database-backed rollout switch cached by common.feature_flags."""

    key = models.CharField(max_length=100, unique=True)
    is_enabled = models.BooleanField(default=False)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "feature_flag"
        ordering = ["key"]

    def __str__(self):
        return f"{self.key}={'on' if self.is_enabled else 'off'}"
