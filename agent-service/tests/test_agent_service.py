import asyncio
import base64
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient
from openai import APIError, APITimeoutError, AsyncOpenAI
from openai.types.chat import ChatCompletionChunk
from openai.types.chat.chat_completion_chunk import Choice as ChunkChoice
from openai.types.chat.chat_completion_chunk import ChoiceDelta

from app.config import settings
from app.java_client import JavaToolRejectedError
from app.main import app
from app.model import MAX_NOTE_CONTENT_LENGTH, AgentRunRequest, SessionContextResult
from app.routers.agent import stream_agent_run
from app.tools.base import ToolResultError

REQUEST = {
    "requestId": "8d09d8f0-3c14-4f81-a67e-f6e3d2c66091",
    "sessionId": 9,
    "user": {"userId": 1, "role": 0},
    "note": {"noteId": 3, "title": "栈和队列", "courseName": "数据结构", "content": "# 栈和队列"},
    "conversationHistory": [],
    "currentQuestion": "栈是什么？",
    "allowedTools": [],
    "toolCapabilities": {},
    "promptVersion": "v2-grounding",
}


@pytest.fixture
def client():
    """Test client fixture."""
    return TestClient(app)


def test_health_returns_protocol_info(client) -> None:
    response = client.get("/internal/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "app_name": "Campus Notes Agent Service",
        "protocol_version": "v1",
    }


def test_stream_requires_service_token(client) -> None:
    response = client.post("/internal/v1/agent/runs/stream", json=REQUEST)

    assert response.status_code == 401
    assert response.json()["detail"] == "missing agent service token"


def test_stream_rejects_invalid_service_token(client) -> None:
    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer wrong-token"},
        json=REQUEST,
    )

    assert response.status_code == 401


@patch("app.routers.agent.get_openai_client")
def test_stream_returns_sse_events_from_llm(mock_get_client, client) -> None:
    # Mock OpenAI stream response
    chunk1 = ChatCompletionChunk(
        id="chunk1",
        model="test",
        object="chat.completion.chunk",
        created=1234567890,
        choices=[
            ChunkChoice(
                index=0,
                delta=ChoiceDelta(content="Hello", role="assistant"),
                finish_reason=None,
            )
        ],
    )
    chunk2 = ChatCompletionChunk(
        id="chunk2",
        model="test",
        object="chat.completion.chunk",
        created=1234567890,
        choices=[
            ChunkChoice(
                index=0,
                delta=ChoiceDelta(content=" world", role=None),
                finish_reason=None,
            )
        ],
    )

    async def mock_stream():
        yield chunk1
        yield chunk2

    mock_client = MagicMock()
    mock_client.chat.completions.create = AsyncMock(return_value=mock_stream())
    mock_get_client.return_value = mock_client

    response = client.post(
        "/internal/v1/agent/runs/stream",
        json=REQUEST,
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
    )
    messages = mock_client.chat.completions.create.await_args.kwargs["messages"]
    provider_args = mock_client.chat.completions.create.await_args.kwargs
    assert provider_args["stream"] is True
    assert "tools" not in provider_args
    assert "tool_choice" not in provider_args
    assert messages[0]["role"] == "system"
    assert REQUEST["note"]["content"] not in messages[0]["content"]
    assert messages[1]["role"] == "user"
    assert REQUEST["note"]["content"] in messages[1]["content"]


    assert response.status_code == 200
    assert "event: chunk" in response.text
    assert 'data: "Hello"' in response.text
    assert 'data: " world"' in response.text
    assert "event: done" in response.text

@patch("app.routers.agent.get_openai_client")
def test_stream_closes_provider_stream_on_error(mock_get_client, client) -> None:
    close_mock = AsyncMock()

    class FailingStream:
        def __aiter__(self):
            return self

        async def __anext__(self):
            raise RuntimeError("provider stream failed")

        async def close(self):
            await close_mock()

    mock_client = MagicMock()
    mock_client.chat.completions.create = AsyncMock(
        return_value=FailingStream()
    )
    mock_get_client.return_value = mock_client

    response = client.post(
        "/internal/v1/agent/runs/stream",
        json=REQUEST,
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
    )

    assert response.status_code == 200
    assert "event: error" in response.text
    close_mock.assert_awaited_once()


@pytest.mark.parametrize(
    ("failure", "safe_message"),
    [
        (RuntimeError("private provider failure"), "Internal server error"),
        (TimeoutError(), "Request timeout"),
        (
            APIError("private provider failure", request=MagicMock(), body=None),
            "LLM provider error",
        ),
        (APITimeoutError(MagicMock()), "Request timeout"),
    ],
)
@patch("app.routers.agent.get_openai_client")
def test_plain_question_errors_are_sanitized(
    mock_get_client, client, failure, safe_message
):
    mock_client = MagicMock()
    mock_client.chat.completions.create = AsyncMock(side_effect=failure)
    mock_get_client.return_value = mock_client

    response = client.post(
        "/internal/v1/agent/runs/stream",
        json=REQUEST,
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
    )

    assert response.status_code == 200
    assert response.text == (
        f'event: error\ndata: "{safe_message}"\n\n'
        "event: done\ndata: {}\n\n"
    )
    assert "private provider failure" not in response.text

@pytest.mark.asyncio
@patch("app.routers.agent.get_openai_client")
async def test_stream_closes_provider_stream_on_cancel(mock_get_client) -> None:
    close_mock = AsyncMock()

    class BlockingStream:
        def __init__(self):
            self.first_chunk = True
            self.block = asyncio.Event()

        def __aiter__(self):
            return self

        async def __anext__(self):
            if self.first_chunk:
                self.first_chunk = False
                return SimpleNamespace(
                    choices=[
                        SimpleNamespace(
                            delta=SimpleNamespace(content="hello")
                        )
                    ]
                )
            await self.block.wait()
            raise StopAsyncIteration

        async def close(self):
            await close_mock()

    mock_client = MagicMock()
    mock_client.chat.completions.create = AsyncMock(
        return_value=BlockingStream()
    )
    mock_get_client.return_value = mock_client

    response = await stream_agent_run(AgentRunRequest.model_validate(REQUEST))
    body_iterator = response.body_iterator

    first_event = await body_iterator.__anext__()
    assert 'data: "hello"' in first_event

    await body_iterator.aclose()

    close_mock.assert_awaited_once()




@patch("app.routers.agent.get_openai_client")
def test_stream_handles_empty_chunk_choices(mock_get_client, client) -> None:
    """Test that empty choices list doesn't crash the stream."""
    chunk_empty = ChatCompletionChunk(
        id="chunk_empty",
        model="test",
        object="chat.completion.chunk",
        created=1234567890,
        choices=[],  # Empty list
    )
    chunk_valid = ChatCompletionChunk(
        id="chunk_valid",
        model="test",
        object="chat.completion.chunk",
        created=1234567890,
        choices=[
            ChunkChoice(
                index=0,
                delta=ChoiceDelta(content="Valid", role="assistant"),
                finish_reason=None,
            )
        ],
    )

    async def mock_stream():
        yield chunk_empty
        yield chunk_valid

    mock_client = MagicMock()
    mock_client.chat.completions.create = AsyncMock(return_value=mock_stream())
    mock_get_client.return_value = mock_client

    response = client.post(
        "/internal/v1/agent/runs/stream",
        json=REQUEST,
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
    )

    assert response.status_code == 200
    # Empty chunk should be skipped silently
    assert 'data: "Valid"' in response.text
    assert "event: done" in response.text


@patch("app.routers.agent.get_openai_client")
def test_stream_handles_api_error(mock_get_client, client) -> None:
    """Test that APIError from provider is handled gracefully."""
    mock_client = MagicMock()
    mock_client.chat.completions.create = AsyncMock(
        side_effect=APIError(
            message="Model not found",
            request=MagicMock(),
            body={"error": "model_not_found"},
        )
    )
    mock_get_client.return_value = mock_client

    response = client.post(
        "/internal/v1/agent/runs/stream",
        json=REQUEST,
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
    )

    assert response.status_code == 200
    assert "event: error" in response.text
    assert "LLM provider error" in response.text
    assert "event: done" in response.text


@patch("app.routers.agent.get_openai_client")
def test_stream_handles_timeout(mock_get_client, client) -> None:
    """Test that timeout is handled with proper error event."""
    mock_client = MagicMock()
    mock_client.chat.completions.create = AsyncMock(side_effect=TimeoutError())
    mock_get_client.return_value = mock_client

    response = client.post(
        "/internal/v1/agent/runs/stream",
        json=REQUEST,
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
    )

    assert response.status_code == 200
    assert "event: error" in response.text
    assert "Request timeout" in response.text


def test_stream_rejects_missing_session_id(client) -> None:
    request = {key: value for key, value in REQUEST.items() if key != "sessionId"}
    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
        json=request,
    )
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "sessionId"]


def test_stream_rejects_empty_note_content(client) -> None:
    request = {
        **REQUEST,
        "note": {**REQUEST["note"], "content": ""},
    }
    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
        json=request,
    )
    assert response.status_code == 422

def test_stream_rejects_oversized_note_content(client) -> None:
    request = {
        **REQUEST,
        "note": {
            **REQUEST["note"],
            "content": "x" * (MAX_NOTE_CONTENT_LENGTH + 1),
        },
    }
    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
        json=request,
    )

    assert response.status_code == 422


def test_stream_rejects_oversized_prompt_context(client) -> None:
    request = {
        **REQUEST,
        "conversationHistory": [
            {"role": "user", "content": "x" * 8_000}
            for _ in range(5)
        ],
    }
    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
        json=request,
    )

    assert response.status_code == 422



def test_stream_rejects_blank_question(client) -> None:
    request = {**REQUEST, "currentQuestion": "   "}
    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
        json=request,
    )
    assert response.status_code == 422


def test_stream_rejects_history_over_protocol_limit(client) -> None:
    request = {
        **REQUEST,
        "conversationHistory": [
            {"role": "user", "content": f"question-{index}"}
            for index in range(11)
        ],
    }
    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
        json=request,
    )
    assert response.status_code == 422


@patch("app.routers.agent.get_openai_client")
def test_stream_accepts_exactly_protocol_limit_history(mock_get_client, client) -> None:
    request = {
        **REQUEST,
        "conversationHistory": [
            {"role": "user", "content": f"question-{index}"} for index in range(10)
        ],
    }

    async def stream():
        yield SimpleNamespace(choices=[SimpleNamespace(delta=SimpleNamespace(content="回答"))])

    mock_get_client.return_value.chat.completions.create = AsyncMock(return_value=stream())
    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
        json=request,
    )
    assert response.text == 'event: chunk\ndata: "回答"\n\nevent: done\ndata: {}\n\n'


def completion(content=None, tool_calls=None, finish_reason=None, reasoning_content=None):
    return SimpleNamespace(
        choices=[SimpleNamespace(
            finish_reason=finish_reason or ("tool_calls" if tool_calls else "stop"),
            message=SimpleNamespace(
                content=content, tool_calls=tool_calls, reasoning_content=reasoning_content,
            ),
        )]
    )


def tool_call(name="summarize", call_id="call-1", arguments="{}"):
    return SimpleNamespace(
        id=call_id, type="function",
        function=SimpleNamespace(name=name, arguments=arguments),
    )


@pytest.fixture
def providers(monkeypatch):
    model = MagicMock()
    model.chat.completions.create = AsyncMock(
        side_effect=[completion(tool_calls=[tool_call()]), completion("最终回答")]
    )
    tool = MagicMock()
    tool.chat.completions.create = AsyncMock(
        return_value=completion('{"summary":"栈是后进先出。"}')
    )
    monkeypatch.setattr("app.routers.agent.get_openai_client", lambda: model)
    for name in ("summarize", "quiz", "mindmap"):
        monkeypatch.setattr(f"app.tools.learning.{name}.get_openai_client", lambda: tool)
    return model.chat.completions.create, tool.chat.completions.create


def post_tools(client, **fields):
    return client.post(
        "/internal/v1/agent/runs/stream",
        json={**REQUEST, "allowedTools": ["summarize"], **fields},
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
    )


def backfilled_invocation(model):
    return json.loads(model.await_args_list[-1].kwargs["messages"][-1]["content"])


def business_fields():
    # Python checks the structural grant; Java alone verifies its signature and TTL.
    claims = {
        "aud": "agent-tool-callback", "exp": 1700000060, "iat": 1700000000,
        "nonce": "00000000-0000-4000-8000-000000000001",
        "noteId": REQUEST["note"]["noteId"], "requestId": REQUEST["requestId"],
        "role": REQUEST["user"]["role"], "sessionId": REQUEST["sessionId"],
        "toolName": "read_session_context", "userId": REQUEST["user"]["userId"],
    }
    payload = json.dumps(claims, sort_keys=True, separators=(",", ":")).encode("utf-8")
    capability = (
        "v1." + base64.urlsafe_b64encode(payload).rstrip(b"=").decode("ascii")
        + "." + base64.urlsafe_b64encode(bytes(32)).rstrip(b"=").decode("ascii")
    )
    return {
        "allowedTools": ["read_session_context"],
        "toolCapabilities": {"read_session_context": capability},
    }


@pytest.fixture
def java_callback(monkeypatch):
    callback = AsyncMock(
        return_value=SessionContextResult.model_validate(
            {"messages": [{"role": "user", "content": "当前会话的安全消息"}]}
        )
    )
    monkeypatch.setattr("app.tools.session_context.JavaToolClient.execute", callback)
    return callback


def test_business_tool_uses_only_server_context_and_keeps_sse(client, providers, java_callback):
    model, learning = providers
    model.side_effect = [
        completion(tool_calls=[tool_call("read_session_context", "call_1", '{"limit":10}')]),
        completion("最终会话回答"),
    ]
    fields = business_fields()
    response = post_tools(client, **fields)
    assert response.text == 'event: chunk\ndata: "最终会话回答"\n\nevent: done\ndata: {}\n\n'
    callback_request = java_callback.await_args.args[0].model_dump(by_alias=True)
    assert callback_request == {
        "toolProtocolVersion": "v1", "requestId": REQUEST["requestId"],
        "invocationId": "call_1", "toolName": "read_session_context",
        "capability": fields["toolCapabilities"]["read_session_context"],
        "context": {
            "user": REQUEST["user"], "note": {"noteId": REQUEST["note"]["noteId"]},
            "session": {"sessionId": REQUEST["sessionId"]},
        }, "arguments": {"limit": 10},
    }
    assert backfilled_invocation(model)["result"] == {
        "messages": [{"role": "user", "content": "当前会话的安全消息"}]
    }
    assert backfilled_invocation(model)["status"] == "succeeded"
    assert fields["toolCapabilities"]["read_session_context"] not in str(model.await_args.kwargs)
    assert [tool["function"]["name"] for tool in model.await_args.kwargs["tools"]] == [
        "read_session_context"
    ]
    java_callback.assert_awaited_once()
    learning.assert_not_awaited()


@pytest.mark.parametrize("capabilities", [None, {}, {"read_session_context": ""}, {"read_session_context": 7}])
def test_missing_business_capability_never_registers_or_executes(
    client, providers, java_callback, capabilities,
):
    model, learning = providers
    response = post_tools(
        client, allowedTools=["read_session_context"], toolCapabilities=capabilities,
    )
    assert response.status_code == 422
    model.assert_not_awaited()
    learning.assert_not_awaited()
    java_callback.assert_not_awaited()


@pytest.mark.parametrize("same_batch", [True, False])
def test_business_tool_is_attempted_at_most_once_per_request(
    client, providers, java_callback, same_batch,
):
    model, _ = providers
    calls = [tool_call("read_session_context", f"call_{number}", '{"limit":10}') for number in (1, 2)]
    model.side_effect = (
        [completion(tool_calls=calls)] if same_batch else
        [completion(tool_calls=[call]) for call in calls]
    )
    response = post_tools(client, **business_fields())
    assert response.text == 'event: error\ndata: "Tool invocation rejected"\n\nevent: done\ndata: {}\n\n'
    assert java_callback.await_count == (0 if same_batch else 1)


@pytest.mark.parametrize(
    "arguments",
    ['{}', '{"limit":0}', '{"limit":11}', '{"limit":true}', '{"limit":"1"}',
     '{"limit":1.0}', '{"limit":1,"noteId":99}', '{"limit":1,"limit":2}'],
)
def test_business_arguments_are_strict_before_any_callback(
    client, providers, java_callback, arguments,
):
    model, _ = providers
    model.side_effect = [completion(tool_calls=[tool_call("read_session_context", "call_1", arguments)])]
    response = post_tools(client, **business_fields())
    assert response.text == 'event: error\ndata: "Tool invocation rejected"\n\nevent: done\ndata: {}\n\n'
    java_callback.assert_not_awaited()


@pytest.mark.parametrize("call_id", ["", " ", "调用", "call_" + "x" * 124, "call\n1"])
def test_business_invocation_id_is_strict_before_callback(client, providers, java_callback, call_id):
    model, _ = providers
    model.side_effect = [completion(tool_calls=[tool_call("read_session_context", call_id, '{"limit":1}')])]
    response = post_tools(client, **business_fields())
    assert 'data: "Tool invocation rejected"' in response.text
    java_callback.assert_not_awaited()


@pytest.mark.parametrize(
    ("failure", "expected_status", "expected_error"),
    [(JavaToolRejectedError("private-rejected-marker"), "rejected", "Tool invocation rejected"),
     (ToolResultError("private-error-marker"), "failed", "Tool result unavailable"),
     (TimeoutError("private-timeout-marker"), "failed", "Tool execution timed out")],
)
def test_business_callback_errors_are_safe_and_do_not_escape_sse(
    client, providers, java_callback, failure, expected_status, expected_error,
):
    model, _ = providers
    java_callback.side_effect = failure
    model.side_effect = [
        completion(tool_calls=[tool_call("read_session_context", "call_1", '{"limit":1}')]),
        completion("安全回答"),
    ]
    response = post_tools(client, **business_fields())
    invocation = backfilled_invocation(model)
    assert invocation["status"] == expected_status
    assert invocation["error"] == expected_error
    assert invocation["result"] is None
    assert "private-" not in str(model.await_args.kwargs)
    assert response.text == 'event: chunk\ndata: "安全回答"\n\nevent: done\ndata: {}\n\n'
    java_callback.assert_awaited_once()


@pytest.mark.parametrize(
    "failure",
    [JavaToolRejectedError("private-rejected-marker"),
     ToolResultError("private-error-marker"),
     TimeoutError("private-timeout-marker")],
)
def test_failed_business_callback_blocks_later_round_retry(
    client, providers, java_callback, failure,
):
    model, learning = providers
    java_callback.side_effect = failure
    model.side_effect = [
        completion(tool_calls=[tool_call("read_session_context", "call_1", '{"limit":1}')]),
        completion(tool_calls=[tool_call("read_session_context", "call_2", '{"limit":1}')]),
        completion("不应出现最终回答"),
    ]
    response = post_tools(client, **business_fields())
    assert response.text == 'event: error\ndata: "Tool invocation rejected"\n\nevent: done\ndata: {}\n\n'
    java_callback.assert_awaited_once()
    assert model.await_count == 2
    learning.assert_not_awaited()


def test_rejected_business_tool_then_provider_failure_remains_safe(client, providers, java_callback):
    model, _ = providers
    java_callback.side_effect = JavaToolRejectedError("private-rejected-marker")
    model.side_effect = [
        completion(tool_calls=[tool_call("read_session_context", "call_1", '{"limit":1}')]),
        APIError("private-provider-marker", httpx.Request("POST", "https://provider.invalid"), body=None),
    ]
    response = post_tools(client, **business_fields())
    assert response.text == 'event: error\ndata: "Tool result unavailable"\n\nevent: done\ndata: {}\n\n'


@pytest.mark.parametrize("empty_token", ["", " "])
def test_empty_configured_service_token_is_never_authenticated(client, monkeypatch, empty_token):
    monkeypatch.setattr(settings, "agent_service_token", empty_token)
    response = client.post(
        "/internal/v1/agent/runs/stream", json=REQUEST,
        headers={"Authorization": "Bearer " + empty_token},
    )
    assert response.status_code == 401


@pytest.mark.parametrize("invalid", [["unknown"], [""], [" "], [7], [None], None, "summarize", {}])
def test_invalid_whitelist_returns_422_before_provider(client, providers, invalid):
    model, tool = providers
    assert post_tools(client, allowedTools=invalid).status_code == 422
    model.assert_not_awaited()
    tool.assert_not_awaited()


def test_successful_tool_round_is_versioned_and_hidden_from_sse(client, providers):
    model, tool = providers
    note = {**REQUEST["note"], "content": ('中文笔记："栈"\\\\\n' * 500) + "末尾"}
    response = post_tools(client, allowedTools=["summarize", "summarize"], note=note)
    assert response.text == 'event: chunk\ndata: "最终回答"\n\nevent: done\ndata: {}\n\n'
    assert backfilled_invocation(model) == {
        "toolProtocolVersion": "v1", "invocationId": "call-1", "toolName": "summarize",
        "arguments": {}, "status": "succeeded", "error": None,
        "result": {"summary": "栈是后进先出。"},
    }
    assert model.await_count == 2
    assert model.await_args.kwargs["stream"] is False
    assert [entry["function"]["name"] for entry in model.await_args.kwargs["tools"]] == ["summarize"]
    assert tool.await_args.kwargs["messages"][1]["content"].endswith(
        f'<note>\n{note["content"]}\n</note>'
    )

@pytest.mark.parametrize(
    ("finish_reason", "tool_calls"),
    [("tool_calls", []), ("stop", [tool_call()])],
)
def test_inconsistent_finish_reason_and_tool_calls_is_rejected(client, providers, finish_reason, tool_calls):
    model, tool = providers
    model.side_effect = [completion("不应被接受", tool_calls, finish_reason=finish_reason)]

    response = post_tools(client)

    assert response.text == (
        'event: error\ndata: "Tool result unavailable"\n\nevent: done\ndata: {}\n\n'
    )
    tool.assert_not_awaited()


def test_failed_tool_with_empty_continuation_returns_safe_error(client, providers):
    model, tool = providers
    model.side_effect = [
        completion(tool_calls=[tool_call()]),
        completion("   "),
    ]
    tool.side_effect = RuntimeError("private-tool-error")

    response = post_tools(client)

    assert response.text == (
        'event: error\ndata: "Tool result unavailable"\n\nevent: done\ndata: {}\n\n'
    )



@pytest.mark.parametrize(
    "invalid",
    [
        tool_call("quiz", "call-2"),  # 已注册但未授权
        tool_call("database", "call-2"),  # 未注册
        tool_call(call_id=""),
        tool_call(call_id=None),
        tool_call(call_id="call-1"),  # 同批 ID 重复
        tool_call(call_id="call-2", arguments="{"),
        tool_call(call_id="call-2", arguments="[]"),
        tool_call(call_id="call-2", arguments="null"),
        tool_call(call_id="call-2", arguments=""),
        tool_call(call_id="call-2", arguments=None),
        tool_call(call_id="call-2", arguments={}),
        tool_call(call_id="call-2", arguments='{"note_content":"forged"}'),
        SimpleNamespace(id="call-2", type="custom", function=None),
    ],
)
def test_invalid_batch_rejects_even_its_valid_first_call(client, providers, invalid):
    model, tool = providers
    model.side_effect = [completion("不应泄露的中间推理", [tool_call(), invalid])]
    response = post_tools(client)
    assert response.text == (
        'event: error\ndata: "Tool invocation rejected"\n\nevent: done\ndata: {}\n\n'
    )
    tool.assert_not_awaited()
    assert model.await_count == 1


@pytest.mark.parametrize("rounds", [1, 3, 5])
def test_tool_round_limit_never_starts_an_extra_request(client, providers, monkeypatch, rounds):
    model, tool = providers
    monkeypatch.setattr(settings, "max_tool_rounds", rounds)
    model.side_effect = [completion(tool_calls=[tool_call(call_id=f"call-{i}")]) for i in range(rounds)]
    response = post_tools(client)
    assert response.text == (
        'event: error\ndata: "Tool execution limit reached"\n\nevent: done\ndata: {}\n\n'
    )
    assert model.await_count == rounds
    assert tool.await_count == rounds - 1


def test_final_answer_on_fifth_round_is_allowed(client, providers):
    model, tool = providers
    model.side_effect = [
        *(completion(tool_calls=[tool_call(call_id=f"call-{i}")]) for i in range(4)),
        completion("第五轮最终答案"),
    ]
    response = post_tools(client)
    assert response.text == 'event: chunk\ndata: "第五轮最终答案"\n\nevent: done\ndata: {}\n\n'
    assert model.await_count == 5
    assert tool.await_count == 4


@pytest.mark.parametrize("result_chars", [256, 257])
def test_result_size_is_checked_at_serialized_utf8_boundary(
    client, providers, monkeypatch, result_chars
):
    model, tool = providers
    monkeypatch.setattr(settings, "max_tool_result_chars", 256)
    result = {"summary": "中" * (result_chars - len(
        '{"toolProtocolVersion":"v1","invocationId":"call-1","toolName":"summarize",'
        '"arguments":{},"status":"succeeded","error":null,"result":{"summary":""}}'
    ))}
    tool.return_value = completion(json.dumps(result, ensure_ascii=False))
    response = post_tools(client)
    invocation = backfilled_invocation(model)
    assert len(model.await_args_list[-1].kwargs["messages"][-1]["content"]) <= 256
    if result_chars == 256:
        assert invocation["result"] == result
        assert invocation["status"] == "succeeded"
    else:
        assert invocation["result"] is None
        assert invocation["error"] == "Tool result unavailable"
    assert response.text == 'event: chunk\ndata: "最终回答"\n\nevent: done\ndata: {}\n\n'


@pytest.mark.parametrize(
    "failure",
    [
        '{"summary":"安全","raw_content":"private-data"}',
        '{"summary":{"raw_content":"private-data"}}',
        '{"summary":"invalid-json-private-data',
        RuntimeError("private-data"),
    ],
)
def test_unsafe_result_is_never_backfilled_or_streamed(client, providers, caplog, failure):
    model, tool = providers
    if isinstance(failure, Exception):
        tool.side_effect = failure
    else:
        tool.return_value = completion(failure)
    response = post_tools(client)
    invocation = backfilled_invocation(model)
    assert invocation["status"] == "failed"
    assert invocation["result"] is None
    assert invocation["error"] == "Tool result unavailable"
    assert "private-data" not in json.dumps(invocation)
    assert "private-data" not in response.text
    assert REQUEST["requestId"] in caplog.text


def test_timeout_cancels_the_tool_before_safely_continuing(client, providers, monkeypatch):
    model, tool = providers
    monkeypatch.setattr(settings, "tool_timeout_seconds", 0.01)
    cancelled = []

    async def wait_until_cancelled(**kwargs):
        try:
            await asyncio.Event().wait()
        finally:
            cancelled.append(True)

    tool.side_effect = wait_until_cancelled
    response = post_tools(client)
    assert cancelled == [True]
    assert backfilled_invocation(model)["error"] == "Tool execution timed out"
    assert response.text == 'event: chunk\ndata: "最终回答"\n\nevent: done\ndata: {}\n\n'


def test_failed_tool_then_provider_failure_remains_a_tool_terminal(client, providers):
    model, tool = providers
    tool.side_effect = RuntimeError("private-tool-error")
    model.side_effect = [
        completion(tool_calls=[tool_call()]),
        APIError("private-provider-error", request=MagicMock(), body=None),
    ]
    response = post_tools(client)
    assert response.text == (
        'event: error\ndata: "Tool result unavailable"\n\nevent: done\ndata: {}\n\n'
    )


def test_tool_continuation_api_timeout_is_sanitized(client, providers):
    model, _ = providers
    model.side_effect = [
        completion(tool_calls=[tool_call()]),
        APITimeoutError(MagicMock()),
    ]
    response = post_tools(client)
    assert response.text == (
        'event: error\ndata: "Tool execution limit reached"\n\nevent: done\ndata: {}\n\n'
    )




@pytest.mark.asyncio
@pytest.mark.parametrize("stage", ["model", "tool"])
async def test_cancellation_stops_pending_tool_path_without_final_events(providers, stage):
    model, tool = providers
    started = asyncio.Event()
    cancelled = asyncio.Event()

    async def block(**kwargs):
        started.set()
        try:
            await asyncio.Event().wait()
        finally:
            cancelled.set()

    if stage == "model":
        model.side_effect = block
    else:
        tool.side_effect = block
    response = await stream_agent_run(
        AgentRunRequest.model_validate({**REQUEST, "allowedTools": ["summarize"]})
    )
    pending = asyncio.create_task(response.body_iterator.__anext__())
    await asyncio.wait_for(started.wait(), timeout=1)
    pending.cancel()
    with pytest.raises(asyncio.CancelledError):
        await pending
    assert cancelled.is_set()
    assert model.await_count == 1
    if stage == "model":
        tool.assert_not_awaited()


@pytest.mark.parametrize(
    ("tool_name", "result"),
    [
        ("summarize", {"summary": "PRIVATE_TOOL_COMPLETION"}),
        ("quiz", {"questions": [
            {
                "question": f"PRIVATE_TOOL_COMPLETION {index}",
                "options": {"A": "后进先出", "B": "先进先出", "C": "随机", "D": "排序"},
                "answer": "A",
            }
            for index in range(3)
        ]}),
        ("mindmap", {"markdown": "# PRIVATE_TOOL_COMPLETION"}),
    ],
)
@pytest.mark.parametrize("finish_reason", ["length", "content_filter", "tool_calls", None])
def test_incomplete_learning_completion_is_backfilled_as_safe_failure(
    client, providers, tool_name, result, finish_reason
):
    model, tool = providers
    model.side_effect = [
        completion(tool_calls=[tool_call(tool_name)]),
        completion("工具未完成，请稍后重试。"),
    ]
    tool.return_value = completion(json.dumps(result))
    tool.return_value.choices[0].finish_reason = finish_reason

    response = post_tools(client, allowedTools=[tool_name])

    assert backfilled_invocation(model) == {
        "toolProtocolVersion": "v1", "invocationId": "call-1", "toolName": tool_name,
        "arguments": {}, "status": "failed", "error": "Tool result unavailable",
        "result": None,
    }
    assert response.text == (
        'event: chunk\ndata: "工具未完成，请稍后重试。"\n\nevent: done\ndata: {}\n\n'
    )
    assert "PRIVATE_TOOL_COMPLETION" not in response.text
    assert "PRIVATE_TOOL_COMPLETION" not in json.dumps(model.await_args.kwargs["messages"])
    assert model.await_count == 2
    assert tool.await_count == 1


@pytest.mark.parametrize("calls", [None, []])
def test_tool_enabled_chat_accepts_first_round_plain_answer(client, providers, calls):
    model, tool = providers
    model.side_effect = [completion("直接回答", calls)]
    response = post_tools(client, allowedTools=["summarize", "quiz", "mindmap"])
    assert response.text == 'event: chunk\ndata: "直接回答"\n\nevent: done\ndata: {}\n\n'
    tool.assert_not_awaited()
    assert model.await_count == 1


@pytest.mark.parametrize("reason", ["length", "content_filter", "insufficient_system_resource", "aborted"])
def test_incomplete_completion_never_becomes_successful_text(client, providers, reason):
    model, tool = providers
    model.side_effect = [completion("不完整且不应保存的回答", finish_reason=reason)]
    response = post_tools(client)
    assert response.text == (
        'event: error\ndata: "Tool result unavailable"\n\nevent: done\ndata: {}\n\n'
    )
    tool.assert_not_awaited()


@pytest.mark.parametrize("pending_stage", ["continuation", "second-tool"])
def test_cumulative_deadline_keeps_failed_tool_terminal(
    client, providers, monkeypatch, pending_stage
):
    model, tool = providers
    monkeypatch.setattr("app.routers.agent.LLM_TIMEOUT_SECONDS", 0.05)
    cancelled = []

    async def delayed(**kwargs):
        try:
            await asyncio.sleep(0.08)
            return completion("不应在总期限后生成的答案")
        except asyncio.CancelledError:
            cancelled.append(True)
            raise

    if pending_stage == "continuation":
        async def continue_after_failure(**kwargs):
            if model.await_count == 1:
                return completion(tool_calls=[tool_call()])
            return await delayed(**kwargs)
        model.side_effect = continue_after_failure
        tool.side_effect = RuntimeError("private-tool-error")
    else:
        model.side_effect = [
            completion(tool_calls=[tool_call(call_id="first"), tool_call(call_id="second")]),
            completion("不应继续"),
        ]
        async def fail_then_wait(**kwargs):
            if tool.await_count == 1:
                raise RuntimeError("private-tool-error")
            return await delayed(**kwargs)
        tool.side_effect = fail_then_wait

    response = post_tools(client)
    assert response.text == (
        'event: error\ndata: "Tool result unavailable"\n\nevent: done\ndata: {}\n\n'
    )
    assert cancelled == [True]


def test_oversized_failure_envelope_terminates_without_backfill(client, providers, monkeypatch):
    model, _ = providers
    monkeypatch.setattr(settings, "max_tool_result_chars", 256)
    model.side_effect = [completion(tool_calls=[tool_call(call_id="x" * 257)])]
    response = post_tools(client)
    assert response.text == (
        'event: error\ndata: "Tool result unavailable"\n\nevent: done\ndata: {}\n\n'
    )
    assert model.await_count == 1


@pytest.mark.asyncio
@pytest.mark.parametrize("quiz_fails", [False, True])
async def test_valid_batch_is_consumed_through_real_sdk_contract(monkeypatch, quiz_fails):
    names = ["summarize", "quiz", "mindmap"]
    calls = [
        {"id": f"call-{name}", "type": "function",
         "function": {"name": name, "arguments": "{}"}}
        for name in names
    ]
    quiz = {"questions": [
        {"question": f"第 {i} 题", "options": {"A": "后进先出", "B": "先进先出", "C": "随机", "D": "排序"}, "answer": "A"}
        for i in range(3)
    ]}
    results = iter([
        {"summary": "  只依据当前笔记的总结  "},
        {"questions": []} if quiz_fails else quiz,
        {"markdown": "\n# 当前笔记\n## 栈\n"},
    ])
    expected_results = [
        {"summary": "只依据当前笔记的总结"},
        None if quiz_fails else quiz,
        {"markdown": "# 当前笔记\n## 栈"},
    ]

    def provider_response(message, reason):
        return httpx.Response(200, json={
            "id": "completion-test", "object": "chat.completion", "created": 0,
            "model": "test-model",
            "choices": [{"index": 0, "finish_reason": reason, "message": message}],
        })

    async def consume(request):
        payload = json.loads(request.content)
        if "tools" not in payload:
            return provider_response(
                {"role": "assistant", "content": json.dumps(next(results), ensure_ascii=False)}, "stop"
            )
        tool_messages = [message for message in payload["messages"] if message["role"] == "tool"]
        if not tool_messages:
            return provider_response(
                {"role": "assistant", "content": None, "tool_calls": calls,
                 "reasoning_content": "不向前端暴露的私有推理"}, "tool_calls"
            )
        assistant = payload["messages"][-4]
        assert assistant["role"] == "assistant"
        assert assistant["reasoning_content"] == "不向前端暴露的私有推理"
        assert assistant["tool_calls"] == calls
        assert [message["tool_call_id"] for message in tool_messages] == [
            call["id"] for call in calls
        ]
        for index, message in enumerate(tool_messages):
            invocation = json.loads(message["content"])
            assert invocation["invocationId"] == message["tool_call_id"]
            assert invocation["toolName"] == names[index]
            assert invocation["result"] == expected_results[index]
            failed = quiz_fails and names[index] == "quiz"
            assert invocation["status"] == ("failed" if failed else "succeeded")
            assert invocation["error"] == ("Tool result unavailable" if failed else None)
        return provider_response({"role": "assistant", "content": "已消费完整学习结果"}, "stop")

    async with AsyncOpenAI(
        base_url="https://provider.invalid/v1", api_key="test-key", max_retries=0,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(consume)),
    ) as sdk:
        monkeypatch.setattr("app.routers.agent.get_openai_client", lambda: sdk)
        for name in names:
            monkeypatch.setattr(f"app.tools.learning.{name}.get_openai_client", lambda: sdk)
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app), base_url="http://agent.test"
        ) as agent:
            response = await agent.post(
                "/internal/v1/agent/runs/stream",
                json={**REQUEST, "allowedTools": names},
                headers={"Authorization": "Bearer dev-agent-secret-2024"},
            )
    assert response.text == 'event: chunk\ndata: "已消费完整学习结果"\n\nevent: done\ndata: {}\n\n'
