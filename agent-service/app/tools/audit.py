"""Redacted structured audit logging for tool invocations."""

import json
import logging
import re
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any, Literal

from pydantic import BaseModel

from app.config import settings

AuditStatus = Literal["succeeded", "rejected", "timed_out", "failed"]

audit_logger = logging.getLogger("app.tools.audit")

ALLOWED_SCALAR_KEYS = frozenset({"limit"})

_BEARER_PATTERN = re.compile(r"bearer\s+\S+", re.IGNORECASE)
_JWT_PATTERN = re.compile(r"eyJ[A-Za-z0-9_.-]+")
_CAPABILITY_PATTERN = re.compile(r"v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")
_SAFE_KEY_PATTERN = re.compile(r"[^A-Za-z0-9_.-]+")
_SAFE_IDENT_PATTERN = re.compile(r"[^A-Za-z0-9_.:-]+")
_UNSAFE_SUMMARY_CHARS = re.compile(r"[\s=\r\n\t]+")

_MAX_KEYS = 10


def _scrub_secret_patterns(text: str) -> str:
    cleaned = _BEARER_PATTERN.sub("[REDACTED]", text)
    cleaned = _JWT_PATTERN.sub("[REDACTED]", cleaned)
    cleaned = _CAPABILITY_PATTERN.sub("[REDACTED]", cleaned)
    service_token = settings.agent_service_token.strip()
    if service_token and service_token in cleaned:
        cleaned = cleaned.replace(service_token, "[REDACTED]")
    return cleaned


def _sanitize_dict_key(raw_key: Any) -> str:
    cleaned = _scrub_secret_patterns(str(raw_key))
    cleaned = _SAFE_KEY_PATTERN.sub("", cleaned)
    if not cleaned:
        return "key"
    return cleaned[:32]


def _summarize_mapping(mapping: Mapping[Any, Any]) -> dict[str, Any]:
    summarized: dict[str, Any] = {}
    for index, (raw_key, item_value) in enumerate(mapping.items()):
        if index >= _MAX_KEYS:
            summarized["_truncated"] = True
            break
        key_str = _sanitize_dict_key(raw_key)
        if (
            raw_key in ALLOWED_SCALAR_KEYS
            and isinstance(item_value, int)
            and not isinstance(item_value, bool)
        ):
            summarized[key_str] = item_value
        else:
            summarized[key_str] = "[REDACTED]"
    return summarized


def _normalize_arguments_for_audit(arguments: Any) -> dict[str, Any] | None:
    if arguments is None:
        return {}
    if isinstance(arguments, BaseModel):
        return _summarize_mapping(arguments.model_dump(mode="json"))
    if isinstance(arguments, Mapping):
        return _summarize_mapping(arguments)
    if isinstance(arguments, str):
        try:
            parsed = json.loads(arguments)
        except (TypeError, ValueError):
            # Never log raw unparseable strings verbatim because they may carry note/secret payloads.
            return None
        return _summarize_mapping(parsed) if isinstance(parsed, Mapping) else {"_redacted": True}
    return {"_redacted": True}


def _truncate_summary(serialized: str, max_length: int) -> str:
    if len(serialized) <= max_length:
        return serialized
    if max_length <= 3:
        return serialized[:max_length]
    return serialized[: max_length - 3] + "..."


def summarize_arguments(arguments: Any, max_length: int = 256) -> str:
    """Serialize tool arguments into allowlist-only redacted JSON bounded by max_length."""
    if max_length <= 0:
        return ""

    sanitized = _normalize_arguments_for_audit(arguments)
    if sanitized is None:
        return '{"_invalid_json":true}'[:max_length]

    serialized = json.dumps(
        sanitized,
        ensure_ascii=False,
        separators=(",", ":"),
        sort_keys=True,
    )
    serialized = _scrub_secret_patterns(serialized)
    serialized = _UNSAFE_SUMMARY_CHARS.sub("", serialized)
    return _truncate_summary(serialized, max_length)


def _sanitize_log_field(
    value: Any,
    *,
    max_length: int = 128,
    fallback: str = "unknown",
    is_args_summary: bool = False,
) -> str:
    if value is None:
        return fallback
    cleaned = _scrub_secret_patterns(str(value))
    if is_args_summary:
        cleaned = _UNSAFE_SUMMARY_CHARS.sub("", cleaned)
    else:
        cleaned = _SAFE_IDENT_PATTERN.sub("", cleaned)
    if not cleaned:
        return fallback
    if len(cleaned) > max_length:
        return cleaned[:max_length]
    return cleaned


def _format_utc(ts: datetime) -> str:
    aware = ts.replace(tzinfo=UTC) if ts.tzinfo is None else ts.astimezone(UTC)
    return aware.isoformat().replace("+00:00", "Z")


def emit_tool_audit(
    *,
    request_id: str,
    invocation_id: str,
    user_id: int,
    tool_name: str,
    prompt_version: str,
    status: AuditStatus,
    args_summary: str,
    started_at: datetime,
    finished_at: datetime,
    duration_ms: int,
    error_code: str | None = None,
) -> None:
    """Emit a structured, redacted tool_audit log line."""
    safe_request_id = _sanitize_log_field(request_id)
    safe_invocation_id = _sanitize_log_field(invocation_id)
    safe_tool_name = _sanitize_log_field(tool_name)
    safe_prompt_version = _sanitize_log_field(prompt_version)
    safe_args_summary = _sanitize_log_field(
        args_summary, max_length=256, fallback="{}", is_args_summary=True
    )
    safe_duration_ms = max(0, int(duration_ms))
    started_str = _format_utc(started_at)
    finished_str = _format_utc(finished_at)

    if error_code:
        safe_error_code = _sanitize_log_field(error_code)
        audit_logger.info(
            "tool_audit requestId=%s invocationId=%s userId=%s toolName=%s "
            "promptVersion=%s status=%s startedAt=%s finishedAt=%s durationMs=%d "
            "argsSummary=%s errorCode=%s",
            safe_request_id,
            safe_invocation_id,
            user_id,
            safe_tool_name,
            safe_prompt_version,
            status,
            started_str,
            finished_str,
            safe_duration_ms,
            safe_args_summary,
            safe_error_code,
            extra={"audit": True},
        )
        return

    audit_logger.info(
        "tool_audit requestId=%s invocationId=%s userId=%s toolName=%s "
        "promptVersion=%s status=%s startedAt=%s finishedAt=%s durationMs=%d "
        "argsSummary=%s",
        safe_request_id,
        safe_invocation_id,
        user_id,
        safe_tool_name,
        safe_prompt_version,
        status,
        started_str,
        finished_str,
        safe_duration_ms,
        safe_args_summary,
        extra={"audit": True},
    )
