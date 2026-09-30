import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from openai import APIError
from openai.types.chat import ChatCompletionChunk
from openai.types.chat.chat_completion_chunk import Choice as ChunkChoice
from openai.types.chat.chat_completion_chunk import ChoiceDelta

from app.main import app
from app.model import MAX_NOTE_CONTENT_LENGTH, AgentRunRequest
from app.routers.agent import stream_agent_run

REQUEST = {
    "requestId": "8d09d8f0-3c14-4f81-a67e-f6e3d2c66091",
    "sessionId": 9,
    "user": {"userId": 1, "role": 0},
    "note": {"noteId": 3, "title": "栈和队列", "courseName": "数据结构", "content": "# 栈和队列"},
    "conversationHistory": [],
    "currentQuestion": "栈是什么？",
    "allowedTools": [],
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


def test_stream_accepts_exactly_protocol_limit_history(client) -> None:
    request = {
        **REQUEST,
        "conversationHistory": [
            {"role": "user", "content": f"question-{index}"}
            for index in range(10)
        ],
    }
    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
        json=request,
    )
    # Should not be rejected for length
    assert response.status_code != 422 or "conversationHistory" not in str(response.json())
