"""Helpers that remove sensitive card data before payment payloads are stored."""

import re
from copy import deepcopy

_SENSITIVE_KEY_PARTS = (
    "card_pan",
    "cardpan",
    "pan",
    "card_number",
    "cardnumber",
    "cvv",
    "cvc",
    "token",
    "card_hash",
    "cardhash",
    "track_id",
)
_MASK_KEYS = {"card_pan", "cardpan", "pan", "card_number", "cardnumber"}


def mask_card_value(value):
    """Keep at most the last 4 digits of a card value, never the full number."""
    if value is None:
        return None
    text = str(value)
    digits = re.sub(r"\D", "", text)
    if len(digits) >= 4:
        return "****" + digits[-4:]
    return "****"


def sanitize_gateway_payload(value):
    """Recursively redact or mask sensitive fields in gateway JSON data."""
    if isinstance(value, dict):
        cleaned = {}
        for key, item in value.items():
            key_text = str(key)
            lowered = key_text.lower()
            if any(part in lowered for part in _SENSITIVE_KEY_PARTS):
                if lowered in _MASK_KEYS or "card_pan" in lowered or "card_number" in lowered:
                    cleaned[key_text] = mask_card_value(item)
                else:
                    cleaned[key_text] = "[REDACTED]"
            else:
                cleaned[key_text] = sanitize_gateway_payload(item)
        return cleaned
    if isinstance(value, list):
        return [sanitize_gateway_payload(item) for item in value]
    if isinstance(value, tuple):
        return [sanitize_gateway_payload(item) for item in value]
    return deepcopy(value)
