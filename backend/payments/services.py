from decimal import Decimal
from django.db import transaction
from django.conf import settings
from common.exceptions import BusinessException
from .repositories import PaymentRepository
from .selectors import PaymentSelector
from .gateways.registry import GATEWAYS
from orders.models import Order
from orders.repositories import OrderRepository
from .models import Payment
from .sanitization import sanitize_gateway_payload

class PaymentService:
    def initiate_payment(self, user, order_id: str, gateway: str = 'zarinpal', request=None) -> dict:
        # Phase 1: short transaction locks and validates only database state.
        import uuid

        is_uuid = False
        try:
            uuid.UUID(str(order_id))
            is_uuid = True
        except (ValueError, AttributeError):
            pass

        with transaction.atomic():
            try:
                if is_uuid:
                    order = Order.objects.select_for_update().get(id=str(order_id))
                else:
                    order = Order.objects.select_for_update().get(order_number=str(order_id))
            except Order.DoesNotExist:
                raise BusinessException("Order not found.", code="order_not_found", status_code=404)
            if order.user_id != user.id and not user.is_staff:
                raise BusinessException("Order not found.", code="order_not_found", status_code=404)
            if order.status not in [Order.Status.AWAITING_PAYMENT, Order.Status.PENDING]:
                raise BusinessException(
                    "Order cannot be paid in its current status.",
                    code="invalid_order_status",
                    status_code=409,
                )
            if gateway not in GATEWAYS:
                raise BusinessException(f"Unknown gateway: {gateway}")
            if order.payments.filter(status=Payment.Status.SUCCEEDED).exists():
                raise BusinessException(
                    "Order already has a successful payment.",
                    code="already_paid",
                    status_code=409,
                )
            amount_toman = int(round(float(order.total))) if order.total is not None else 0
            if amount_toman <= 0:
                raise BusinessException("Invalid order amount.")
            payment = PaymentRepository.create_payment(order, user, str(amount_toman), gateway)
            payment_id = payment.id
            order_id_value = order.id

        # Phase 2: outbound HTTP call happens with no database row locks held.
        gateway_cls = GATEWAYS.get(gateway)
        if not gateway_cls:
            raise BusinessException(f"Unknown gateway: {gateway}")
        gw = gateway_cls()
        try:
            result = gw.create_transaction(payment, order, request=request)
        except Exception:
            with transaction.atomic():
                failed = Payment.objects.select_for_update().filter(id=payment_id).first()
                if failed:
                    failed.status = Payment.Status.FAILED
                    failed.save(update_fields=["status", "updated_at"])
            raise

        # Phase 3: persist the gateway result in a second short transaction.
        with transaction.atomic():
            payment = Payment.objects.select_for_update().get(id=payment_id)
            order = Order.objects.select_for_update().get(id=order_id_value)
            update_fields = {
                'status': result['status'],
                'gateway_reference': result.get('gateway_reference'),
                'raw_response': sanitize_gateway_payload(result['raw_response']),
            }
            if result.get('authority'):
                update_fields['authority'] = result['authority']
            PaymentRepository.update_payment(payment, **update_fields)

            if result['status'] == Payment.Status.SUCCEEDED:
                from orders.services import OrderService

                order_service = OrderService()
                order_service.transition_status(
                    str(order.id), Order.Status.PAID, note='Payment succeeded'
                )
                order.refresh_from_db()
                order.payment = payment
                order.save(update_fields=["payment", "updated_at"])
                payment.refresh_from_db()

        return self._serialize_payment(payment)

    @transaction.atomic
    def verify_callback(self, gateway: str, request_data: dict) -> dict:
        # H10: gateway allowlist check
        if gateway not in GATEWAYS:
            raise BusinessException(f"Unknown gateway: {gateway}")

        gateway_cls = GATEWAYS.get(gateway)
        gw = gateway_cls()
        # Verify is server-to-server gateway-side (Zarinpal v4 verify.json);
        # the browser-facing query params are never trusted on their own.
        result = gw.verify_callback(request_data)
        # H10: validate result structure
        if not result or 'gateway_reference' not in result or 'status' not in result:
            raise BusinessException("Invalid gateway response.")
        # Truncate callback_data to prevent JSON bomb
        if isinstance(request_data, dict) and len(str(request_data)) > 10000:
            request_data = {"truncated": True}

        # Find payment by authority (redirect-style callbacks) or gateway_reference
        payment = None
        authority = result.get('authority')
        if authority:
            payment = Payment.objects.select_for_update().filter(authority=authority).first()
        if payment is None:
            payment = Payment.objects.select_for_update().filter(gateway_reference=result['gateway_reference']).first()
        if not payment:
            raise BusinessException(
                "Payment not found for this reference.",
                code="payment_not_found",
                status_code=404,
            )

        # H10: fix inverted logic - check before update, idempotent handling
        was_succeeded = payment.status == Payment.Status.SUCCEEDED
        is_now_succeeded = result['status'] == Payment.Status.SUCCEEDED

        update_fields = {
            'status': result['status'],
            'raw_response': sanitize_gateway_payload(result['raw_response']),
            'callback_data': sanitize_gateway_payload(request_data),
        }
        if result.get('gateway_reference'):
            update_fields['gateway_reference'] = result['gateway_reference']

        # Only update if status changing
        if payment.status != result['status']:
            PaymentRepository.update_payment(payment, **update_fields)
            payment.refresh_from_db()
        else:
            # Still update callback_data for audit
            PaymentRepository.update_payment(payment, **update_fields)
            payment.refresh_from_db()

        if is_now_succeeded and not was_succeeded:
            # Transition order to PAID if not already, order locked
            order = Order.objects.select_for_update().get(id=payment.order_id)
            if order.status not in [Order.Status.PAID, Order.Status.PACKING, Order.Status.SHIPPING, Order.Status.DELIVERED]:
                from orders.services import OrderService
                order_service = OrderService()
                order_service.transition_status(str(order.id), Order.Status.PAID, note='Payment verified via callback')
                order.refresh_from_db()
                order.payment = payment
                order.save(update_fields=["payment", "updated_at"])
        return {'message': 'Callback processed.', 'payment': self._serialize_payment(payment)}

    def _serialize_payment(self, payment) -> dict:
        return {
            'id': str(payment.id),
            'order_id': str(payment.order_id),
            'order_number': payment.order.order_number,
            'authority': payment.authority,
            'amount': int(round(float(payment.amount))) if payment.amount is not None else 0,
            'gateway': payment.gateway,
            'status': payment.status,
            'gateway_reference': payment.gateway_reference,
            'created_at': payment.created_at.isoformat(),
            'redirect_url': (payment.raw_response or {}).get('redirect_url'),
        }
