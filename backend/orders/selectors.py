from django.db.models import Prefetch, Q
from .models import Order, OrderItem


class OrderSelector:
    @staticmethod
    def get_user_orders(user, statuses: list[str] | None = None) -> list[Order]:
        queryset = Order.objects.filter(user=user)
        if statuses:
            queryset = queryset.filter(status__in=statuses)
        return (
            queryset
            .select_related("user", "address")
            .prefetch_related(
                Prefetch(
                    "items",
                    queryset=OrderItem.objects.select_related(
                        "variant__product", "product"
                    ),
                ),
                "status_history",
                "payments",
            )
            .order_by("-placed_at")
        )

    @staticmethod
    def get_order_by_number(order_number: str) -> Order or None:
        # M2: strict match only on order_number, no UUID fallback to prevent BOLA confusion
        if not order_number:
            return None
        return (
            Order.objects.filter(order_number=order_number)
            .select_related("user", "address")
            .prefetch_related(
                Prefetch(
                    "items",
                    queryset=OrderItem.objects.select_related(
                        "variant__product", "product"
                    ),
                ),
                "status_history",
                "payments",
            )
            .first()
        )

    @staticmethod
    def get_order_by_id(order_id: str) -> Order or None:
        if not order_id:
            return None
        import uuid
        is_valid_uuid = False
        try:
            uuid.UUID(str(order_id))
            is_valid_uuid = True
        except Exception:
            pass

        if is_valid_uuid:
            order = (
                Order.objects.filter(id=order_id)
                .select_related("user", "address")
                .prefetch_related(
                    Prefetch(
                        "items",
                        queryset=OrderItem.objects.select_related(
                            "variant__product", "product"
                        ),
                    ),
                    "status_history",
                    "payments",
                )
                .first()
            )
            if order:
                return order

        return (
            Order.objects.filter(order_number=order_id)
            .select_related("user", "address")
            .prefetch_related(
                Prefetch(
                    "items",
                    queryset=OrderItem.objects.select_related(
                        "variant__product", "product"
                    ),
                ),
                "status_history",
                "payments",
            )
            .first()
        )

    @staticmethod
    def get_all_orders() -> list[Order]:
        return (
            Order.objects.select_related("user", "address")
            .prefetch_related(
                Prefetch(
                    "items",
                    queryset=OrderItem.objects.select_related(
                        "variant__product", "product"
                    ),
                ),
                "status_history",
                "payments",
            )
            .order_by("-placed_at")
        )
