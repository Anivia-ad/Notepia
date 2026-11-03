"""Validate Java-issued capabilities; Python never creates or changes grants."""

import base64
import hmac
import json
import re
from typing import Any
from uuid import UUID

CAPABILITY_AUDIENCE = "agent-tool-callback"
BUSINESS_TOOL_NAME = "read_session_context"
CAPABILITY_KEYS = frozenset(
    {
        "aud", "exp", "iat", "nonce", "noteId", "requestId", "role",
        "sessionId", "toolName", "userId",
    }
)
_CAPABILITY_PATTERN = re.compile(r"v1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\Z")


def strict_json_loads(value: str | bytes) -> Any:
    """Reject ambiguous duplicate keys and non-JSON numeric constants."""

    def object_pairs(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
        result: dict[str, Any] = {}
        for key, item in pairs:
            if key in result:
                raise ValueError("duplicate JSON key")
            result[key] = item
        return result

    def invalid_constant(value: str) -> Any:
        raise ValueError("invalid JSON constant")

    return json.loads(value, object_pairs_hook=object_pairs, parse_constant=invalid_constant)


def canonical_uuid(value: Any, *, version: int | None = None) -> str:
    if not isinstance(value, str) or not value.isascii():
        raise ValueError("UUID must be canonical")
    parsed = UUID(value)
    if str(parsed) != value or (version is not None and parsed.version != version):
        raise ValueError("UUID must be canonical")
    return value


def _decode_base64url(value: str) -> bytes:
    decoded = base64.b64decode(value + "=" * (-len(value) % 4), altchars=b"-_", validate=True)
    if base64.urlsafe_b64encode(decoded).rstrip(b"=").decode("ascii") != value:
        raise ValueError("capability encoding must be canonical")
    return decoded


def parse_capability(value: Any) -> dict[str, Any]:
    """Validate the frozen claim schema and canonical payload encoding."""
    if not isinstance(value, str):
        raise ValueError("invalid capability format")  # noqa: TRY004 - schema failures use ValueError
    matched = _CAPABILITY_PATTERN.fullmatch(value)
    if matched is None:
        raise ValueError("invalid capability format")
    try:
        payload = _decode_base64url(matched[1])
        signature = _decode_base64url(matched[2])
        claims = strict_json_loads(payload.decode("utf-8"))
        if not isinstance(claims, dict) or set(claims) != CAPABILITY_KEYS:
            raise ValueError("invalid capability claims")
        if len(signature) != 32:
            raise ValueError("invalid capability signature")
        for key in ("exp", "iat", "noteId", "role", "sessionId", "userId"):
            if type(claims[key]) is not int:
                raise ValueError("capability integers must be strict")
        if claims["iat"] < 0 or claims["exp"] != claims["iat"] + 60:
            raise ValueError("invalid capability lifetime")
        if any(claims[key] <= 0 for key in ("noteId", "sessionId", "userId")):
            raise ValueError("invalid capability identity")
        if claims["role"] not in (0, 1):
            raise ValueError("invalid capability role")
        if claims["aud"] != CAPABILITY_AUDIENCE or claims["toolName"] != BUSINESS_TOOL_NAME:
            raise ValueError("invalid capability audience or tool")
        canonical_uuid(claims["requestId"])
        canonical_uuid(claims["nonce"], version=4)
        canonical = json.dumps(
            claims, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False
        ).encode("utf-8")
        if not hmac.compare_digest(payload, canonical):
            raise ValueError("capability payload must be canonical")
    except (UnicodeError, ValueError, TypeError) as exc:
        raise ValueError("invalid capability format") from exc
    return claims


def validate_capability_binding(
    capability: str, *, request_id: str, user_id: int, role: int,
    note_id: int, session_id: int, tool_name: str = BUSINESS_TOOL_NAME,
) -> None:
    claims = parse_capability(capability)
    expected = {
        "requestId": request_id, "userId": user_id, "role": role,
        "noteId": note_id, "sessionId": session_id, "toolName": tool_name,
    }
    for key, value in expected.items():
        matched = (
            hmac.compare_digest(claims[key], value)
            if isinstance(value, str) else claims[key] == value
        )
        if not matched:
            raise ValueError("capability does not match the request")
