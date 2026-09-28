from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from openai import APIError
from openai.types.chat import ChatCompletionChunk
from openai.types.chat.chat_completion_chunk import Choice as ChunkChoice
from openai.types.chat.chat_completion_chunk import ChoiceDelta

from app.main import app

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

    assert response.status_code == 200
    assert "event: chunk" in response.text
    assert 'data: "Hello"' in response.text
    assert 'data: " world"' in response.text
    assert "event: done" in response.text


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
