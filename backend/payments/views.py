from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from core.throttling import FailClosedScopedRateThrottle as ScopedRateThrottle
from rest_framework.views import APIView
from django.conf import settings
from django.http import HttpResponseRedirect
from urllib.parse import urlencode
from common.exceptions import BusinessException
from .services import PaymentService
from .serializers import InitiatePaymentSerializer


def _callback_authority(data) -> str:
    lowered = {str(k).lower(): v for k, v in dict(data or {}).items()}
    return str(lowered.get("authority") or lowered.get("aauthority") or "unknown")[:128]


def _enforce_authority_rate_limit(gateway: str, data) -> None:
    from django.core.cache import cache

    authority = _callback_authority(data)
    limit = int(getattr(settings, "PAYMENT_CALLBACK_AUTHORITY_RATE", 10))
    key = f"payment:callback:{gateway}:{authority}"
    try:
        attempts = int(cache.get(key, 0) or 0)
        if attempts >= limit:
            raise BusinessException(
                "Too many payment callback attempts. Try again later.",
                code="callback_rate_limited",
                status_code=429,
            )
        cache.set(key, attempts + 1, 60)
    except BusinessException:
        raise
    except Exception:
        pass


class PaymentViewSet(viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "payment"
    service = PaymentService()

    @action(detail=False, methods=['post'], serializer_class=InitiatePaymentSerializer)
    def initiate(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = self.service.initiate_payment(
            user=request.user,
            order_id=serializer.validated_data['order_id'],
            gateway=serializer.validated_data.get('gateway', 'zarinpal'),
            request=request,
        )
        return Response(result, status=status.HTTP_200_OK)


class CallbackViewSet(viewsets.GenericViewSet):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "payment_callback"

    @action(detail=False, methods=['get', 'post'], url_path=r'(?P<gateway>[\w-]+)')
    def callback(self, request, gateway=None):
        # H10: gateway allowlist is enforced in service, but also validate path param length
        if gateway and len(gateway) > 30:
            return Response({"detail": "Invalid gateway"}, status=status.HTTP_400_BAD_REQUEST)
        data = {**request.query_params.dict(), **dict(request.data or {})}
        _enforce_authority_rate_limit(gateway, data)
        service = PaymentService()
        result = service.verify_callback(gateway, data)
        payment = result.get('payment') or {}
        # Unauthenticated callers only get the minimum status fields.
        return Response({
            'message': 'Callback processed.',
            'status': payment.get('status'),
            'gateway_reference': payment.get('gateway_reference'),
        })


class PaymentCallbackResultView(APIView):
    """GET landing for redirect-style gateways (Zarinpal StartPay return).

    Verifies server-side, then 302-redirects the browser to the frontend
    result route with the outcome in the query string. Errors never enumerate:
    they collapse to status=error in the redirect."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "payment_callback"

    def _redirect_url(self, **params):
        base = settings.FRONTEND_URL.rstrip('/') + getattr(settings, 'ZARINPAL_RETURN_PATH', '/payment-result')
        # Stable frontend contract: status and ref are always emitted (ref may be
        # empty on cancelled/failed flows) so the result page never re-derives keys.
        clean = {k: ("" if v is None else str(v)) for k, v in params.items() if v is not None or k in ("status", "ref")}
        return f"{base}?{urlencode(clean)}" if clean else base

    def get(self, request, gateway=None):
        if not gateway or len(gateway) > 30:
            return HttpResponseRedirect(self._redirect_url(status='invalid_gateway'))
        try:
            data = dict(request.query_params.items())
            _enforce_authority_rate_limit(gateway, data)
            result = PaymentService().verify_callback(gateway, data)
        except BusinessException:
            return HttpResponseRedirect(self._redirect_url(status='error'))
        payment = result.get('payment') or {}
        return HttpResponseRedirect(self._redirect_url(
            order=payment.get('order_number'),
            payment=payment.get('id'),
            status=payment.get('status'),
            ref=payment.get('gateway_reference'),
            amount=payment.get('amount'),
            gateway=payment.get('gateway'),
        ))
