import logging

import requests
from django.conf import settings

from core.circuit_breaker import CircuitBreaker, CircuitBreakerOpen

logger = logging.getLogger(__name__)

BASE = "https://api.sms.ir/v1"
TIMEOUT = 10
SMS_CIRCUIT = CircuitBreaker("sms_ir")


class SmsIrError(RuntimeError):
    """Structured sms.ir error carrying HTTP/provider codes and retryability."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int | None = None,
        provider_status=None,
        retryable: bool = False,
        payload: dict | None = None,
    ):
        super().__init__(message)
        self.status_code = status_code
        self.provider_status = provider_status
        self.retryable = retryable
        self.payload = payload or {}


def _is_retryable_http_status(status_code: int | None) -> bool:
    return status_code is None or status_code == 429 or status_code >= 500


def _parse_json(resp) -> dict:
    if not getattr(resp, "content", None):
        return {}
    try:
        data = resp.json()
        return data if isinstance(data, dict) else {"raw": data}
    except ValueError:
        return {"raw": (getattr(resp, "text", "") or "")[:300]}


def _raise_for_sms_ir(action: str, resp, payload: dict) -> None:
    status_code = getattr(resp, "status_code", None)
    provider_status = payload.get("status")
    retryable = _is_retryable_http_status(status_code)
    if status_code == 200 and provider_status is not None and provider_status != 1:
        # Provider explicitly rejected the payload with HTTP 200; do not retry blindly.
        retryable = False
    raise SmsIrError(
        f"sms.ir {action} failed {status_code}: {payload}",
        status_code=status_code,
        provider_status=provider_status,
        retryable=retryable,
        payload=payload,
    )


def _post(url, **kwargs):
    try:
        return SMS_CIRCUIT.call(requests.post, url, **kwargs)
    except CircuitBreakerOpen as exc:
        raise SmsIrError(f"sms.ir circuit open: {exc}", retryable=True) from exc


def _headers():
    return {
        "X-API-KEY": settings.SMS_IR_API_KEY,
        "Content-Type": "application/json",
        "Accept": "application/json",
    }


def send_verify(mobile: str, template_id: int, parameters: list[dict]) -> dict:
    """POST /send/verify - service line, bypasses blacklist. Returns data dict."""
    resp = _post(
        f"{BASE}/send/verify",
        json={"mobile": mobile, "templateId": int(template_id), "parameters": parameters},
        headers=_headers(),
        timeout=TIMEOUT,
    )
    payload = _parse_json(resp)
    if resp.status_code != 200 or payload.get("status") != 1:
        _raise_for_sms_ir("verify", resp, payload)
    return payload.get("data", {})


def send_bulk(line_number, message_text: str, mobiles: list[str]) -> dict:
    resp = _post(
        f"{BASE}/send/bulk",
        json={
            "lineNumber": int(line_number) if str(line_number).isdigit() else line_number,
            "messageText": message_text,
            "mobiles": mobiles,
        },
        headers=_headers(),
        timeout=TIMEOUT,
    )
    payload = _parse_json(resp)
    if resp.status_code != 200 or payload.get("status") != 1:
        _raise_for_sms_ir("bulk", resp, payload)
    return payload.get("data", {})


def get_credit():
    try:
        resp = SMS_CIRCUIT.call(
            requests.get, f"{BASE}/credit", headers=_headers(), timeout=TIMEOUT
        )
    except CircuitBreakerOpen as exc:
        raise SmsIrError(f"sms.ir circuit open: {exc}", retryable=True) from exc
    payload = _parse_json(resp)
    if resp.status_code != 200 or payload.get("status") != 1:
        _raise_for_sms_ir("credit", resp, payload)
    return payload.get("data")
