"""Java callback transport and strict protocol boundary tests."""

import base64
import hashlib
import hmac
import json
import time
from copy import deepcopy

import httpx
import pytest
from pydantic import ValidationError

from app.config import Settings
from app.java_client import JavaToolClient, JavaToolRejectedError
from app.model import AgentToolRequest
from app.tools.base import ToolResultError

REQUEST_ID = "00000000-0000-4000-8000-000000000002"
SECRET = "test-agent-tool-capability-secret"
SERVICE_TOKEN = "test-callback-service-token"
PRIVATE_MARKER = "PRIVATE_JAVA_DETAIL"


def capability(issued_at=None):
    """Sign independently so forwarding tests exercise the wire contract."""
    if issued_at is None:
        issued_at = int(time.time())
    claims = {
        "aud": "agent-tool-callback",
        "exp": issued_at + 60,
        "iat": issued_at,
        "nonce": "00000000-0000-4000-8000-000000000001",
        "noteId": 3,
        "requestId": REQUEST_ID,
        "role": 0,
        "sessionId": 9,
        "toolName": "read_session_context",
        "userId": 7,
    }
    payload = json.dumps(claims, sort_keys=True, separators=(",", ":")).encode("utf-8")
    encoded_payload = base64.urlsafe_b64encode(payload).decode("ascii").rstrip("=")
    signed_content = f"v1.{encoded_payload}"
    signature = hmac.new(
        SECRET.encode("utf-8"), signed_content.encode("utf-8"), hashlib.sha256
    ).digest()
    encoded_signature = base64.urlsafe_b64encode(signature).decode("ascii").rstrip("=")
    return f"{signed_content}.{encoded_signature}"


@pytest.fixture
def callback_payload():
    return {
        "toolProtocolVersion": "v1",
        "requestId": REQUEST_ID,
        "invocationId": "call_1",
        "toolName": "read_session_context",
        "capability": capability(),
        "context": {
            "user": {"userId": 7, "role": 0},
            "note": {"noteId": 3},
            "session": {"sessionId": 9},
        },
        "arguments": {"limit": 10},
    }


@pytest.fixture
def callback_settings():
    return Settings(
        _env_file=None,
        agent_service_token=SERVICE_TOKEN,
        java_backend_url="http://java.test:9090/",
        java_tool_callback_timeout_seconds=2,
        ai_base_url="https://provider.test/v1",
        ai_api_key="test-provider-key",
        ai_model="test-model",
        ai_temperature=0.0,
    )


def succeeded_response(content="中文消息：\"栈\"\n后进先出。"):
    return {
        "toolProtocolVersion": "v1",
        "requestId": REQUEST_ID,
        "invocationId": "call_1",
        "toolName": "read_session_context",
        "status": "succeeded",
        "error": None,
        "result": {"messages": [{"role": "user", "content": content}]},
    }


def encode_response(payload):
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


async def execute_with_response(settings, payload, response):
    calls = []

    def handle(request):
        calls.append(request)
        return response

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
        callback = JavaToolClient(settings, client=client)
        try:
            return await callback.execute(AgentToolRequest.model_validate(payload))
        finally:
            assert len(calls) == 1, "callbacks must never retry a consumed capability"


@pytest.mark.asyncio
async def test_callback_forwards_exact_capability_context_token_and_timeout(
    callback_settings, callback_payload
):
    calls = []
    expected = succeeded_response()

    def handle(request):
        calls.append(request)
        assert request.method == "POST"
        assert str(request.url) == "http://java.test:9090/internal/v1/agent/tools/execute"
        assert request.headers["authorization"] == f"Bearer {SERVICE_TOKEN}"
        assert request.headers["content-type"] == "application/json"
        assert json.loads(request.content) == callback_payload
        assert request.extensions["timeout"] == dict.fromkeys(
            ["connect", "read", "write", "pool"], 2
        )
        return httpx.Response(200, content=encode_response(expected))

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
        result = await JavaToolClient(callback_settings, client=client).execute(
            AgentToolRequest.model_validate(callback_payload)
        )

    assert result.model_dump() == expected["result"]
    assert len(calls) == 1


@pytest.mark.asyncio
async def test_callback_accepts_empty_successful_history(callback_settings, callback_payload):
    response = succeeded_response()
    response["result"]["messages"] = []
    result = await execute_with_response(
        callback_settings, callback_payload, httpx.Response(200, json=response)
    )
    assert result.model_dump() == {"messages": []}


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("toolProtocolVersion", "v2"),
        ("requestId", "00000000-0000-4000-8000-000000000003"),
        ("invocationId", "call_other"),
        ("toolName", "summarize"),
    ],
)
async def test_response_echo_mismatch_is_safe_failure(
    callback_settings, callback_payload, field, value
):
    response = succeeded_response(PRIVATE_MARKER)
    response[field] = value
    with pytest.raises(ToolResultError) as exc:
        await execute_with_response(
            callback_settings, callback_payload, httpx.Response(200, json=response)
        )
    assert PRIVATE_MARKER not in str(exc.value)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("wire_name", "python_name"),
    [
        ("toolProtocolVersion", "tool_protocol_version"),
        ("requestId", "request_id"),
        ("invocationId", "invocation_id"),
        ("toolName", "tool_name"),
    ],
)
async def test_response_rejects_python_field_names_on_wire(
    callback_settings, callback_payload, wire_name, python_name
):
    response = succeeded_response()
    response[python_name] = response.pop(wire_name)
    with pytest.raises(ToolResultError):
        await execute_with_response(
            callback_settings, callback_payload, httpx.Response(200, json=response)
        )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "field",
    ["toolProtocolVersion", "requestId", "invocationId", "toolName", "status", "error", "result"],
)
async def test_success_envelope_requires_every_protocol_field(
    callback_settings, callback_payload, field
):
    response = succeeded_response()
    del response[field]
    with pytest.raises(ToolResultError):
        await execute_with_response(
            callback_settings, callback_payload, httpx.Response(200, json=response)
        )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("path", "value"),
    [
        (("status",), "rejected"),
        (("status",), "failed"),
        (("status",), "requested"),
        (("status",), "running"),
        (("error",), {"code": "TOOL_FORBIDDEN", "message": PRIVATE_MARKER}),
        (("result",), None),
        (("result", "messages"), {}),
        (("result", "messages"), [PRIVATE_MARKER]),
        (("result", "messages"), [{"role": "system", "content": PRIVATE_MARKER}]),
        (("result", "messages"), [{"role": "assistant", "content": 1}]),
        (("result", "messages"), [{"role": "user", "content": True}]),
        (("result", "messages"), [{"role": "user"}]),
        (("result", "messages"), [{"content": PRIVATE_MARKER}]),
        (("result", "messages"), [{"role": "user", "content": "ok", "raw_content": PRIVATE_MARKER}]),
        (("result", "unknown"), PRIVATE_MARKER),
        (("unknown",), PRIVATE_MARKER),
    ],
)
async def test_invalid_success_schema_never_exposes_java_details(
    callback_settings, callback_payload, path, value
):
    response = succeeded_response()
    target = response
    for key in path[:-1]:
        target = target[key]
    target[path[-1]] = value
    with pytest.raises(ToolResultError) as exc:
        await execute_with_response(
            callback_settings, callback_payload, httpx.Response(200, json=response)
        )
    assert PRIVATE_MARKER not in str(exc.value)


@pytest.mark.asyncio
@pytest.mark.parametrize("invalid", ["malformed", "array", "global_result", "duplicate_top", "duplicate_result", "duplicate_message", "nan", "infinity", "invalid_utf8"])
async def test_callback_rejects_non_strict_json(
    callback_settings, callback_payload, invalid
):
    encoded = encode_response(succeeded_response())
    if invalid == "malformed":
        encoded = b'{"result":'
    elif invalid == "array":
        encoded = b"[]"
    elif invalid == "global_result":
        encoded = encode_response({"code": 1, "msg": PRIVATE_MARKER, "data": succeeded_response()})
    elif invalid == "duplicate_top":
        encoded = encoded.replace(b'"status":"succeeded"', b'"status":"succeeded","status":"succeeded"')
    elif invalid == "duplicate_result":
        encoded = encoded.replace(b'"result":{', b'"result":{"messages":[],')
    elif invalid == "duplicate_message":
        encoded = encoded.replace(b'"role":"user"', b'"role":"user","role":"user"')
    elif invalid == "nan":
        encoded = encoded.replace(b'"error":null', b'"error":NaN')
    elif invalid == "infinity":
        encoded = encoded.replace(b'"error":null', b'"error":Infinity')
    elif invalid == "invalid_utf8":
        encoded = encoded.replace("中文".encode(), b"\xff")
    with pytest.raises(ToolResultError) as exc:
        await execute_with_response(
            callback_settings, callback_payload, httpx.Response(200, content=encoded)
        )
    assert PRIVATE_MARKER not in str(exc.value)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("status", "code", "message"),
    [
        (401, "AGENT_AUTHENTICATION_FAILED", "agent authentication failed"),
        (403, "TOOL_FORBIDDEN", "tool access forbidden"),
        (422, "UNSUPPORTED_TOOL_PROTOCOL", "unsupported tool protocol"),
        (422, "UNKNOWN_TOOL", "unknown tool"),
        (422, "INVALID_TOOL_ARGUMENT", "invalid tool argument"),
        (422, "INVALID_CAPABILITY_FORMAT", "invalid capability format"),
    ],
)
async def test_callback_auth_permission_and_schema_errors_are_rejected_without_retry(
    callback_settings, callback_payload, status, code, message
):
    with pytest.raises(JavaToolRejectedError):
        await execute_with_response(
            callback_settings,
            callback_payload,
            httpx.Response(status, json={"code": code, "message": message, "data": None}),
        )


@pytest.mark.asyncio
@pytest.mark.parametrize("status", [401, 403, 422])
async def test_rejected_http_details_are_never_returned(callback_settings, callback_payload, status):
    with pytest.raises(JavaToolRejectedError) as exc:
        await execute_with_response(
            callback_settings, callback_payload, httpx.Response(status, text=PRIVATE_MARKER)
        )
    assert PRIVATE_MARKER not in str(exc.value)
    assert SERVICE_TOKEN not in str(exc.value)
    assert callback_payload["capability"] not in str(exc.value)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("status", "payload"),
    [
        (500, {"code": "TOOL_EXECUTION_FAILED", "message": "tool execution failed", "data": None}),
        (500, {"code": "TOOL_RESULT_TOO_LARGE", "message": "tool result too large", "data": None}),
        (500, {"exception": PRIVATE_MARKER}),
        (200, {"code": "TOOL_FORBIDDEN", "message": "tool access forbidden", "data": None}),
        (201, succeeded_response()),
        (302, succeeded_response()),
        (404, {"message": PRIVATE_MARKER}),
    ],
)
async def test_failed_http_or_error_envelope_is_safe_failure(
    callback_settings, callback_payload, status, payload
):
    with pytest.raises(ToolResultError) as exc:
        await execute_with_response(
            callback_settings, callback_payload, httpx.Response(status, json=payload)
        )
    assert PRIVATE_MARKER not in str(exc.value)


@pytest.mark.asyncio
@pytest.mark.parametrize("target_bytes", [7999, 8000, 8001])
async def test_complete_utf8_envelope_byte_boundary(
    callback_settings, callback_payload, target_bytes
):
    empty_size = len(encode_response(succeeded_response("")))
    count, remainder = divmod(target_bytes - empty_size, len("栈".encode()))
    content = "栈" * count + "x" * remainder
    encoded = encode_response(succeeded_response(content))
    assert len(encoded) == target_bytes
    assert len(encoded.decode("utf-8")) < 8000
    response = httpx.Response(200, content=encoded)
    if target_bytes > 8000:
        with pytest.raises(ToolResultError):
            await execute_with_response(callback_settings, callback_payload, response)
    else:
        result = await execute_with_response(callback_settings, callback_payload, response)
        assert result.model_dump() == {"messages": [{"role": "user", "content": content}]}


@pytest.mark.asyncio
@pytest.mark.parametrize("timeout", [True, False])
async def test_callback_transport_failure_is_safe_and_never_retried(
    callback_settings, callback_payload, timeout
):
    calls = []

    def handle(request):
        calls.append(request)
        error_type = httpx.ReadTimeout if timeout else httpx.ConnectError
        raise error_type(PRIVATE_MARKER, request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
        expected_error = TimeoutError if timeout else ToolResultError
        with pytest.raises(expected_error) as exc:
            await JavaToolClient(callback_settings, client=client).execute(
                AgentToolRequest.model_validate(callback_payload)
            )
    assert len(calls) == 1
    assert PRIVATE_MARKER not in str(exc.value)


@pytest.mark.asyncio
async def test_empty_security_configuration_fails_before_network(
    callback_settings, callback_payload
):
    # Bypass startup validation to exercise the client's own fail-closed boundary.
    invalid_settings = callback_settings.model_copy(update={"agent_service_token": ""})
    calls = []

    def handle(request):
        calls.append(request)
        return httpx.Response(200, json=succeeded_response())

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
        with pytest.raises(JavaToolRejectedError):
            await JavaToolClient(invalid_settings, client=client).execute(
                AgentToolRequest.model_validate(callback_payload)
            )
    assert calls == []


@pytest.mark.asyncio
@pytest.mark.parametrize("invalid_grant", ["expired", "forged_signature"])
async def test_java_remains_authoritative_for_signature_and_expiration(
    callback_settings, callback_payload, invalid_grant
):
    if invalid_grant == "expired":
        callback_payload["capability"] = capability(issued_at=1700000000)
    else:
        original = callback_payload["capability"]
        callback_payload["capability"] = original[:-1] + ("Q" if original[-1] == "A" else "A")
    calls = []

    def handle(request):
        calls.append(request)
        assert json.loads(request.content)["capability"] == callback_payload["capability"]
        return httpx.Response(
            403,
            json={"code": "TOOL_FORBIDDEN", "message": "tool access forbidden", "data": None},
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
        with pytest.raises(JavaToolRejectedError):
            await JavaToolClient(callback_settings, client=client).execute(
                AgentToolRequest.model_validate(callback_payload)
            )
    assert len(calls) == 1


@pytest.mark.parametrize(
    ("path", "value"),
    [
        (("toolProtocolVersion",), "v2"),
        (("requestId",), "not-a-uuid"),
        (("requestId",), "00000000000040008000000000000002"),
        (("invocationId",), ""),
        (("invocationId",), "中文"),
        (("invocationId",), "x" * 129),
        (("toolName",), "unknown_tool"),
        (("capability",), ""),
        (("capability",), "opaque"),
        (("capability",), "v2.payload.signature"),
        (("capability",), None),
        (("capability",), 1),
        (("context", "user", "userId"), 0),
        (("context", "user", "userId"), True),
        (("context", "user", "role"), True),
        (("context", "user", "role"), "0"),
        (("context", "user", "role"), 2),
        (("context", "note", "noteId"), -1),
        (("context", "note", "noteId"), "3"),
        (("context", "session", "sessionId"), 9.0),
        (("arguments", "limit"), 0),
        (("arguments", "limit"), 11),
        (("arguments", "limit"), True),
        (("arguments", "limit"), "10"),
        (("arguments", "limit"), 10.0),
        (("arguments",), {}),
    ],
)
def test_callback_request_rejects_coercion_invalid_identity_and_arguments(
    callback_payload, path, value
):
    payload = deepcopy(callback_payload)
    target = payload
    for key in path[:-1]:
        target = target[key]
    target[path[-1]] = value
    with pytest.raises(ValidationError):
        AgentToolRequest.model_validate(payload)


@pytest.mark.parametrize(
    "path",
    [(), ("context",), ("context", "user"), ("context", "note"), ("context", "session"), ("arguments",)],
)
def test_callback_request_rejects_unknown_fields_at_every_level(callback_payload, path):
    payload = deepcopy(callback_payload)
    target = payload
    for key in path:
        target = target[key]
    target["untrusted_extra"] = PRIVATE_MARKER
    with pytest.raises(ValidationError):
        AgentToolRequest.model_validate(payload)


@pytest.mark.parametrize(
    ("path", "wire_name", "python_name"),
    [
        ((), "toolProtocolVersion", "tool_protocol_version"),
        ((), "requestId", "request_id"),
        ((), "invocationId", "invocation_id"),
        ((), "toolName", "tool_name"),
        (("context", "user"), "userId", "user_id"),
        (("context", "note"), "noteId", "note_id"),
        (("context", "session"), "sessionId", "session_id"),
    ],
)
def test_callback_request_rejects_python_field_names_on_wire(
    callback_payload, path, wire_name, python_name,
):
    payload = deepcopy(callback_payload)
    target = payload
    for key in path:
        target = target[key]
    target[python_name] = target.pop(wire_name)
    with pytest.raises(ValidationError):
        AgentToolRequest.model_validate(payload)
