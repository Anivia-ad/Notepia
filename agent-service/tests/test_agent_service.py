from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

REQUEST = {
    "requestId": "550e8400-e29b-41d4-a716-446655440000",
    "user": {"userId": 1, "role": 0},
    "note": {
        "noteId": 10,
        "title": "数据结构",
        "courseName": "算法基础",
        "content": "# 栈和队列",
    },
    "conversationHistory": [],
    "currentQuestion": "栈是什么？",
    "allowedTools": ["summarize"],
    "promptVersion": "v1",
}


def test_health_returns_protocol_info() -> None:
    response = client.get("/internal/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "app_name": "Campus Notes Agent Service",
        "protocol_version": "v1",
    }


def test_stream_requires_service_token() -> None:
    response = client.post("/internal/v1/agent/runs/stream", json=REQUEST)

    assert response.status_code == 401
    assert response.json()["detail"] == "missing agent service token"


def test_stream_rejects_invalid_service_token() -> None:
    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer wrong-token"},
        json=REQUEST,
    )

    assert response.status_code == 401


def test_stream_returns_mock_sse_events() -> None:
    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-token"},
        json=REQUEST,
    )

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    assert "event: chunk" in response.text
    assert "event: done" in response.text
    assert REQUEST["requestId"] in response.text
    assert 'data: "模拟回答：已收到当前笔记内容。"' in response.text


def test_stream_rejects_invalid_request_id() -> None:
    request = {**REQUEST, "requestId": "not-a-uuid"}

    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-token"},
        json=request,
    )

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "requestId"]


def test_stream_rejects_empty_allowed_tools() -> None:
    request = {**REQUEST, "allowedTools": []}

    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-token"},
        json=request,
    )

    assert response.status_code == 422


def test_stream_rejects_empty_note_content() -> None:
    request = {
        **REQUEST,
        "note": {**REQUEST["note"], "content": ""},
    }

    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-token"},
        json=request,
    )

    assert response.status_code == 422


def test_stream_rejects_blank_question() -> None:
    request = {**REQUEST, "currentQuestion": "   "}

    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-token"},
        json=request,
    )

    assert response.status_code == 422


def test_stream_rejects_history_over_protocol_limit() -> None:
    request = {
        **REQUEST,
        "conversationHistory": [
            {"role": "user", "content": f"question-{index}"}
            for index in range(13)
        ],
    }

    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-token"},
        json=request,
    )

    assert response.status_code == 422


def test_stream_accepts_conversation_history() -> None:
    request = {
        **REQUEST,
        "conversationHistory": [
            {"role": "user", "content": "什么是队列？"},
            {"role": "assistant", "content": "队列遵循先进先出。"},
        ],
    }

    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-token"},
        json=request,
    )

    assert response.status_code == 200
