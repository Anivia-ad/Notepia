import asyncio
import inspect
import json
import logging
import time
from collections.abc import AsyncIterator, Mapping, Sequence
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from types import MappingProxyType
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from openai import APIError, APITimeoutError
from pydantic import BaseModel

from app.auth import verify_agent_token
from app.capability import BUSINESS_TOOL_NAME, strict_json_loads
from app.client import get_openai_client
from app.config import settings
from app.model import KNOWN_TOOL_NAMES, AgentRunRequest, ToolInvocation
from app.prompts.registry import get_prompt_bundle
from app.tools.audit import AuditStatus, emit_tool_audit, summarize_arguments
from app.tools.base import (
    BaseTool,
    ToolContext,
    ToolError,
    ToolRejectedError,
    ToolTimeoutError,
)
from app.tools.idempotency import (
    DuplicateInvocationError,
    ToolIdempotencyGuard,
    get_idempotency_guard,
)
from app.tools.registry import ToolRegistry, ToolRegistryError, get_registry

router = APIRouter(prefix="/internal/v1/agent", tags=["Agent Service"])
logger = logging.getLogger(__name__)

SSE_MEDIA_TYPE = "text/event-stream"
LLM_TIMEOUT_SECONDS = 30.0
SAFE_TOOL_REJECTION = "Tool invocation rejected"
SAFE_TOOL_RESULT_ERROR = "Tool result unavailable"
SAFE_TOOL_TIMEOUT = "Tool execution timed out"
SAFE_TOOL_ROUND_LIMIT = "Tool execution limit reached"


class AgentProtocolError(Exception):
    """Provider response does not match the internal model-call contract."""


class ToolBatchRejected(Exception):
    """At least one call in a model response failed pre-execution validation."""


@dataclass(frozen=True)
class PreparedToolCall:
    invocation_id: str
    tool_name: str
    tool: BaseTool
    arguments: BaseModel


@dataclass
class _ToolRunState:
    tool_started: bool = False
    tool_failed: bool = False
    attempted_business_tools: set[str] = field(default_factory=set)


@router.post(
    "/runs/stream",
    dependencies=[Depends(verify_agent_token)],
)
async def stream_agent_run(
    request: AgentRunRequest,
) -> StreamingResponse:
    registry = get_registry()
    try:
        allowed_tools = registry.normalize_allowed(request.allowed_tools)
    except ToolRegistryError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="allowedTools contains an unknown or invalid tool",
        ) from exc

    body_iterator = (
        _plain_events(request)
        if not allowed_tools
        else _tool_events(request, allowed_tools, registry)
    )
    return StreamingResponse(
        body_iterator,
        media_type=SSE_MEDIA_TYPE,
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


async def _open_plain_stream(request: AgentRunRequest) -> Any:
    _log_request_started(request)
    client = get_openai_client()
    messages = _build_messages(request)
    return await client.chat.completions.create(
        model=settings.ai_model,
        messages=messages,
        temperature=settings.ai_temperature,
        stream=True,
        timeout=LLM_TIMEOUT_SECONDS,
    )


def _extract_chunk_content(chunk: Any) -> str | None:
    choices = _read(chunk, "choices")
    if not choices:
        return None
    delta = _read(choices[0], "delta")
    content = _read(delta, "content")
    return content if isinstance(content, str) and content else None


def _log_and_map_plain_error(request: AgentRunRequest, exc: Exception) -> str:
    if isinstance(exc, APITimeoutError):
        logger.exception(
            "agent requestId=%s sessionId=%s timeout",
            request.request_id,
            request.session_id,
        )
        return "Request timeout"
    if isinstance(exc, APIError):
        logger.exception(
            "agent requestId=%s sessionId=%s API error",
            request.request_id,
            request.session_id,
        )
        return "LLM provider error"
    if isinstance(exc, TimeoutError):
        logger.exception(
            "agent requestId=%s sessionId=%s timeout after %ss",
            request.request_id,
            request.session_id,
            LLM_TIMEOUT_SECONDS,
        )
        return "Request timeout"
    logger.exception(
        "agent requestId=%s sessionId=%s unexpected error",
        request.request_id,
        request.session_id,
    )
    return "Internal server error"


async def _plain_events(request: AgentRunRequest):
    stream = None
    try:
        stream = await _open_plain_stream(request)
        async for chunk in stream:
            content = _extract_chunk_content(chunk)
            if content is not None:
                yield _chunk_event(content)
        yield _done_event()
    except asyncio.CancelledError:
        raise
    # SSE stream boundary must map all non-cancellation exceptions to sanitized error events.
    except Exception as exc:  # noqa: BLE001
        for event in _error_events(_log_and_map_plain_error(request, exc)):
            yield event
    finally:
        await _close_stream(stream, request)


def _build_tool_context(request: AgentRunRequest) -> ToolContext:
    return ToolContext(
        request_id=str(request.request_id),
        user_id=request.user.user_id,
        note_id=request.note.note_id,
        session_id=request.session_id,
        note_title=request.note.title,
        course_name=request.note.course_name,
        note_content=request.note.content,
        user_role=request.user.role,
        tool_capabilities=MappingProxyType(request.tool_capabilities),
        prompt_version=request.prompt_version,
    )


async def _request_tool_completion(
    client: Any,
    messages: list[dict[str, Any]],
    definitions: Any,
) -> Any:
    return await client.chat.completions.create(
        model=settings.ai_model,
        messages=messages,
        temperature=settings.ai_temperature,
        stream=False,
        timeout=LLM_TIMEOUT_SECONDS,
        tools=definitions,
        tool_choice="auto",
    )


def _final_answer_events(message: Any, *, tool_started: bool) -> list[str]:
    content = _read(message, "content")
    if isinstance(content, str) and content.strip():
        return [_chunk_event(content), _done_event()]
    error_message = SAFE_TOOL_RESULT_ERROR if tool_started else "LLM provider error"
    return list(_error_events(error_message))


async def _execute_tool_round(
    *,
    request: AgentRunRequest,
    allowed_tools: Sequence[str],
    registry: ToolRegistry,
    context: ToolContext,
    messages: list[dict[str, Any]],
    model_message: Any,
    raw_tool_calls: Any,
    round_index: int,
    state: _ToolRunState,
    idempotency_guard: ToolIdempotencyGuard,
) -> list[str] | None:
    try:
        prepared_calls = _prepare_tool_calls(
            raw_tool_calls,
            allowed_tools,
            registry,
            state.attempted_business_tools,
        )
    except ToolBatchRejected:
        logger.warning(
            "agent requestId=%s rejected model tool batch",
            request.request_id,
        )
        _emit_rejected_batch_audit(request, raw_tool_calls)
        return list(_error_events(SAFE_TOOL_REJECTION))

    if round_index + 1 == settings.max_tool_rounds:
        logger.warning(
            "agent requestId=%s reached max tool rounds=%s",
            request.request_id,
            settings.max_tool_rounds,
        )
        return list(_error_events(SAFE_TOOL_ROUND_LIMIT))

    state.tool_started = True
    invocations: list[ToolInvocation] = []
    async for invocation in _execute_tool_calls(
        prepared_calls,
        context,
        request,
        state.attempted_business_tools,
        idempotency_guard,
    ):
        invocations.append(invocation)
        if invocation.status in {"rejected", "failed"}:
            state.tool_failed = True
    _append_tool_messages(messages, model_message, prepared_calls, invocations)
    return None


def _log_and_map_tool_error(
    request: AgentRunRequest,
    exc: Exception,
    state: _ToolRunState,
) -> str:
    if isinstance(exc, (APITimeoutError, TimeoutError)):
        logger.exception(
            "agent requestId=%s sessionId=%s timeout",
            request.request_id,
            request.session_id,
        )
        if state.tool_started:
            return SAFE_TOOL_RESULT_ERROR if state.tool_failed else SAFE_TOOL_ROUND_LIMIT
        return "Request timeout"
    if isinstance(exc, APIError):
        logger.exception(
            "agent requestId=%s sessionId=%s API error",
            request.request_id,
            request.session_id,
        )
        return SAFE_TOOL_RESULT_ERROR if state.tool_failed else "LLM provider error"
    logger.exception(
        "agent requestId=%s sessionId=%s unexpected tool error",
        request.request_id,
        request.session_id,
    )
    return SAFE_TOOL_RESULT_ERROR


async def _run_tool_loop(
    request: AgentRunRequest,
    allowed_tools: Sequence[str],
    registry: ToolRegistry,
    state: _ToolRunState,
    idempotency_guard: ToolIdempotencyGuard,
) -> list[str]:
    _log_request_started(request)
    client = get_openai_client()
    messages = _build_messages(request)
    context = _build_tool_context(request)
    definitions = registry.get_openai_functions(allowed_tools)

    async with asyncio.timeout(LLM_TIMEOUT_SECONDS):
        for round_index in range(settings.max_tool_rounds):
            response = await _request_tool_completion(client, messages, definitions)
            message = _response_message(response)
            raw_tool_calls = _read(message, "tool_calls")
            if not raw_tool_calls:
                return _final_answer_events(message, tool_started=state.tool_started)
            terminal_events = await _execute_tool_round(
                request=request,
                allowed_tools=allowed_tools,
                registry=registry,
                context=context,
                messages=messages,
                model_message=message,
                raw_tool_calls=raw_tool_calls,
                round_index=round_index,
                state=state,
                idempotency_guard=idempotency_guard,
            )
            if terminal_events is not None:
                return terminal_events
    return list(_error_events(SAFE_TOOL_RESULT_ERROR))


async def _tool_events(
    request: AgentRunRequest,
    allowed_tools: Sequence[str],
    registry: ToolRegistry,
):
    state = _ToolRunState()
    idempotency_guard = get_idempotency_guard()
    try:
        events = await _run_tool_loop(
            request, allowed_tools, registry, state, idempotency_guard
        )
    except asyncio.CancelledError:
        raise
    # SSE stream boundary must map all non-cancellation exceptions to sanitized error events.
    except Exception as exc:  # noqa: BLE001
        events = list(_error_events(_log_and_map_tool_error(request, exc, state)))
    for event in events:
        yield event


def _build_messages(request: AgentRunRequest) -> list[dict[str, Any]]:
    bundle = get_prompt_bundle(request.prompt_version)
    messages: list[dict[str, Any]] = [
        {
            "role": "system",
            "content": bundle.agent.system,
        },
        {
            "role": "user",
            "content": bundle.agent.note_user_template.format(
                note_content=request.note.content
            ),
        },
    ]
    messages.extend(
        {"role": message.role, "content": message.content}
        for message in request.conversation_history
    )
    messages.append({"role": "user", "content": request.current_question})
    return messages


def _validate_call_identity(
    raw_call: Any,
    allowed: set[str],
    invocation_ids: set[str],
) -> tuple[str, str, Any]:
    if _read(raw_call, "type") != "function":
        raise ToolBatchRejected
    invocation_id = _read(raw_call, "id")
    function = _read(raw_call, "function")
    tool_name = _read(function, "name")
    if (
        not isinstance(invocation_id, str)
        or not invocation_id.strip()
        or invocation_id in invocation_ids
        or not isinstance(tool_name, str)
        or not tool_name.strip()
        or tool_name not in allowed
    ):
        raise ToolBatchRejected
    return invocation_id, tool_name, function


def _validate_business_tool_call(
    tool_name: str,
    invocation_id: str,
    business_tools: set[str],
) -> None:
    if tool_name != BUSINESS_TOOL_NAME:
        return
    if (
        tool_name in business_tools
        or len(invocation_id) > 128
        or any(not 0x21 <= ord(character) <= 0x7E for character in invocation_id)
    ):
        raise ToolBatchRejected
    business_tools.add(tool_name)


def _prepare_single_tool_call(
    raw_call: Any,
    allowed: set[str],
    registry: ToolRegistry,
    invocation_ids: set[str],
    business_tools: set[str],
) -> PreparedToolCall:
    invocation_id, tool_name, function = _validate_call_identity(
        raw_call, allowed, invocation_ids
    )
    tool = registry.get(tool_name)
    if tool is None:
        raise ToolBatchRejected
    _validate_business_tool_call(tool_name, invocation_id, business_tools)
    invocation_ids.add(invocation_id)
    arguments = _parse_tool_arguments(_read(function, "arguments"))
    try:
        validated_arguments = tool.validate_arguments(arguments)
    except ToolError as exc:
        raise ToolBatchRejected from exc
    return PreparedToolCall(
        invocation_id=invocation_id,
        tool_name=tool_name,
        tool=tool,
        arguments=validated_arguments,
    )


def _prepare_tool_calls(
    raw_tool_calls: Any,
    allowed_tools: Sequence[str],
    registry: ToolRegistry,
    attempted_business_tools: set[str] | None = None,
) -> list[PreparedToolCall]:
    if not isinstance(raw_tool_calls, list) or not raw_tool_calls:
        raise ToolBatchRejected

    allowed = set(allowed_tools)
    invocation_ids: set[str] = set()
    business_tools = set(attempted_business_tools or ())
    return [
        _prepare_single_tool_call(
            raw_call, allowed, registry, invocation_ids, business_tools
        )
        for raw_call in raw_tool_calls
    ]


def _parse_tool_arguments(raw_arguments: Any) -> dict[str, Any]:
    if not isinstance(raw_arguments, str):
        raise ToolBatchRejected
    try:
        parsed = strict_json_loads(raw_arguments)
    except (TypeError, ValueError) as exc:
        raise ToolBatchRejected from exc
    if not isinstance(parsed, dict):
        raise ToolBatchRejected
    return parsed


def _claim_business_tool_slot(
    tool_name: str,
    attempted_business_tools: set[str] | None,
) -> None:
    if tool_name != BUSINESS_TOOL_NAME or attempted_business_tools is None:
        return
    if tool_name in attempted_business_tools:
        raise ToolRejectedError(SAFE_TOOL_REJECTION)
    attempted_business_tools.add(tool_name)


def _build_succeeded_or_oversized_outcome(
    call: PreparedToolCall,
    arguments: dict[str, Any],
    result_model: BaseModel,
) -> tuple[AuditStatus, str | None, ToolInvocation]:
    result = result_model.model_dump(mode="json")
    if _contains_key(result, "raw_content"):
        raise ToolError(SAFE_TOOL_RESULT_ERROR)
    invocation = ToolInvocation(
        invocationId=call.invocation_id,
        toolName=call.tool_name,
        arguments=arguments,
        status="succeeded",
        result=result,
    )
    if len(invocation.model_dump_json(by_alias=True)) > settings.max_tool_result_chars:
        return (
            "failed",
            "TOOL_RESULT_TOO_LARGE",
            _failed_invocation(call, arguments, SAFE_TOOL_RESULT_ERROR),
        )
    return "succeeded", None, invocation


def _map_tool_exception_to_outcome(
    request: AgentRunRequest,
    call: PreparedToolCall,
    arguments: dict[str, Any],
    exc: Exception,
) -> tuple[AuditStatus, str, ToolInvocation]:
    if isinstance(exc, TimeoutError):
        logger.warning(
            "agent requestId=%s invocationId=%s tool timed out",
            request.request_id,
            call.invocation_id,
        )
        return (
            "timed_out",
            "TOOL_TIMEOUT",
            _failed_invocation(call, arguments, SAFE_TOOL_TIMEOUT),
        )
    if isinstance(exc, ToolRejectedError):
        logger.warning(
            "agent requestId=%s invocationId=%s tool invocation rejected",
            request.request_id,
            call.invocation_id,
        )
        error_code = (
            "DUPLICATE_INVOCATION"
            if isinstance(exc, DuplicateInvocationError)
            else "TOOL_REJECTED"
        )
        invocation = ToolInvocation(
            invocationId=call.invocation_id,
            toolName=call.tool_name,
            arguments=arguments,
            status="rejected",
            error=SAFE_TOOL_REJECTION,
        )
        return "rejected", error_code, invocation
    if isinstance(exc, ToolError):
        logger.warning(
            "agent requestId=%s invocationId=%s tool rejected its result errorType=%s",
            request.request_id,
            call.invocation_id,
            type(exc).__name__,
        )
        if isinstance(exc, ToolTimeoutError):
            return (
                "timed_out",
                "TOOL_TIMEOUT",
                _failed_invocation(call, arguments, SAFE_TOOL_TIMEOUT),
            )
        return (
            "failed",
            "TOOL_ERROR",
            _failed_invocation(call, arguments, SAFE_TOOL_RESULT_ERROR),
        )
    logger.warning(
        "agent requestId=%s invocationId=%s unexpected tool exception errorType=%s",
        request.request_id,
        call.invocation_id,
        type(exc).__name__,
    )
    return (
        "failed",
        "TOOL_UNEXPECTED_ERROR",
        _failed_invocation(call, arguments, SAFE_TOOL_RESULT_ERROR),
    )


async def _execute_single_tool_call(
    call: PreparedToolCall,
    context: ToolContext,
    request: AgentRunRequest,
    attempted_business_tools: set[str] | None,
    guard: ToolIdempotencyGuard,
) -> ToolInvocation:
    arguments = call.arguments.model_dump(mode="json")
    args_summary = summarize_arguments(arguments)
    started_at = datetime.now(UTC)
    start_mono = time.monotonic()

    async def _invoke() -> BaseModel:
        return await asyncio.wait_for(
            call.tool.execute(
                replace(context, invocation_id=call.invocation_id),
                arguments,
            ),
            timeout=settings.tool_timeout_seconds,
        )

    try:
        _claim_business_tool_slot(call.tool_name, attempted_business_tools)
        result_model = await guard.run_once(
            str(request.request_id),
            call.invocation_id,
            _invoke,
        )
        audit_status, error_code, invocation = _build_succeeded_or_oversized_outcome(
            call, arguments, result_model
        )
    # Catch-all ensures unexpected tool exceptions map to safe redacted audit and error SSE.
    except Exception as exc:  # noqa: BLE001
        audit_status, error_code, invocation = _map_tool_exception_to_outcome(
            request, call, arguments, exc
        )

    _emit_call_audit(
        request,
        call,
        status=audit_status,
        args_summary=args_summary,
        started_at=started_at,
        start_mono=start_mono,
        error_code=error_code,
    )
    return invocation


async def _execute_tool_calls(
    calls: Sequence[PreparedToolCall],
    context: ToolContext,
    request: AgentRunRequest,
    attempted_business_tools: set[str] | None = None,
    idempotency_guard: ToolIdempotencyGuard | None = None,
) -> AsyncIterator[ToolInvocation]:
    guard = idempotency_guard or get_idempotency_guard()
    for call in calls:
        yield await _execute_single_tool_call(
            call, context, request, attempted_business_tools, guard
        )


def _emit_call_audit(
    request: AgentRunRequest,
    call: PreparedToolCall,
    *,
    status: AuditStatus,
    args_summary: str,
    started_at: datetime,
    start_mono: float,
    error_code: str | None = None,
) -> None:
    finished_at = datetime.now(UTC)
    duration_ms = max(0, int((time.monotonic() - start_mono) * 1000))
    emit_tool_audit(
        request_id=str(request.request_id),
        invocation_id=call.invocation_id,
        user_id=request.user.user_id,
        tool_name=call.tool_name,
        prompt_version=request.prompt_version,
        status=status,
        args_summary=args_summary,
        started_at=started_at,
        finished_at=finished_at,
        duration_ms=duration_ms,
        error_code=error_code,
    )


def _extract_rejected_call_metadata(raw_call: Any) -> tuple[str, str, Any]:
    if raw_call is None:
        return "unknown", "unknown", None
    raw_id = _read(raw_call, "id")
    invocation_id = (
        raw_id.strip() if isinstance(raw_id, str) and raw_id.strip() else "unknown"
    )
    function = _read(raw_call, "function")
    if function is None:
        return invocation_id, "unknown", None
    raw_name = _read(function, "name")
    tool_name = (
        raw_name
        if isinstance(raw_name, str) and raw_name in KNOWN_TOOL_NAMES
        else "unknown"
    )
    return invocation_id, tool_name, _read(function, "arguments")


def _emit_rejected_batch_audit(request: AgentRunRequest, raw_tool_calls: Any) -> None:
    now = datetime.now(UTC)
    calls = (
        raw_tool_calls
        if isinstance(raw_tool_calls, list) and raw_tool_calls
        else [None]
    )
    for raw_call in calls:
        invocation_id, tool_name, raw_args = _extract_rejected_call_metadata(raw_call)
        emit_tool_audit(
            request_id=str(request.request_id),
            invocation_id=invocation_id,
            user_id=request.user.user_id,
            tool_name=tool_name,
            prompt_version=request.prompt_version,
            status="rejected",
            args_summary=summarize_arguments(raw_args),
            started_at=now,
            finished_at=now,
            duration_ms=0,
            error_code="TOOL_BATCH_REJECTED",
        )


def _failed_invocation(
    call: PreparedToolCall,
    arguments: dict[str, Any],
    error: str,
) -> ToolInvocation:
    return ToolInvocation(
        invocationId=call.invocation_id,
        toolName=call.tool_name,
        arguments=arguments,
        status="failed",
        error=error,
    )


def _append_tool_messages(
    messages: list[dict[str, Any]],
    model_message: Any,
    calls: Sequence[PreparedToolCall],
    invocations: Sequence[ToolInvocation],
) -> None:
    assistant_tool_calls = [
        {
            "id": call.invocation_id,
            "type": "function",
            "function": {
                "name": call.tool_name,
                "arguments": json.dumps(
                    call.arguments.model_dump(mode="json"),
                    ensure_ascii=False,
                ),
            },
        }
        for call in calls
    ]
    content = _read(model_message, "content")
    assistant_message = {
        "role": "assistant",
        "content": content if isinstance(content, str) else "",
        "tool_calls": assistant_tool_calls,
    }
    reasoning = _read(model_message, "reasoning_content")
    if isinstance(reasoning, str):
        assistant_message["reasoning_content"] = reasoning
    messages.append(assistant_message)
    for invocation in invocations:
        content = invocation.model_dump_json(by_alias=True)
        if len(content) > settings.max_tool_result_chars:
            # 极长调用 ID 连安全摘要也放不下时直接终止，不回填超限协议载荷。
            raise AgentProtocolError("tool invocation exceeds result limit")
        messages.append(
            {
                "role": "tool",
                "tool_call_id": invocation.invocation_id,
                "content": content,
            }
        )


def _response_message(response: Any) -> Any:
    choices = _read(response, "choices")
    if not choices:
        raise AgentProtocolError("provider response has no choices")
    finish_reason = _read(choices[0], "finish_reason")
    if finish_reason not in {"stop", "tool_calls"}:
        raise AgentProtocolError("provider response is incomplete")
    message = _read(choices[0], "message")
    if message is None:
        raise AgentProtocolError("provider response has no message")
    raw_tool_calls = _read(message, "tool_calls")
    if finish_reason == "tool_calls" and (
        not isinstance(raw_tool_calls, list) or not raw_tool_calls
    ):
        raise AgentProtocolError("tool_calls finish reason requires tool calls")
    if finish_reason == "stop" and raw_tool_calls not in (None, []):
        raise AgentProtocolError("stop finish reason cannot contain tool calls")
    return message




def _read(value: Any, key: str, default: Any = None) -> Any:
    if isinstance(value, Mapping):
        return value.get(key, default)
    return getattr(value, key, default)


def _contains_key(value: Any, key: str) -> bool:
    if isinstance(value, Mapping):
        return key in value or any(_contains_key(item, key) for item in value.values())
    if isinstance(value, list):
        return any(_contains_key(item, key) for item in value)
    return False


def _log_request_started(request: AgentRunRequest) -> None:
    logger.info(
        "agent requestId=%s sessionId=%s promptVersion=%s started user=%s",
        request.request_id,
        request.session_id,
        request.prompt_version,
        request.user.user_id,
    )


def _chunk_event(content: str) -> str:
    return f"event: chunk\ndata: {json.dumps(content, ensure_ascii=False)}\n\n"


def _error_events(message: str):
    yield f"event: error\ndata: {json.dumps(message, ensure_ascii=False)}\n\n"
    yield _done_event()


def _done_event() -> str:
    return "event: done\ndata: {}\n\n"


async def _close_stream(stream: Any, request: AgentRunRequest) -> None:
    if stream is None:
        logger.info(
            "agent requestId=%s sessionId=%s stream closed",
            request.request_id,
            request.session_id,
        )
        return
    close = getattr(stream, "close", None)
    if close is not None:
        try:
            result = close()
            if inspect.isawaitable(result):
                await result
        except Exception:
            logger.warning(
                "agent requestId=%s sessionId=%s failed to close provider stream",
                request.request_id,
                request.session_id,
                exc_info=True,
            )
    logger.info(
        "agent requestId=%s sessionId=%s stream closed",
        request.request_id,
        request.session_id,
    )
