from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

REQUEST = {
    "sessionId": 9,
    "user": {"userId": 1, "role": 0},
    "note": {"content": "# 栈和队列"},
    "conversationHistory": [],
    "currentQuestion": "栈是什么？",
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
    assert "data: {}" in response.text
    assert 'data: "模拟回答：已收到当前笔记内容。"' in response.text


def test_stream_rejects_missing_session_id() -> None:
    request = {key: value for key, value in REQUEST.items() if key != "sessionId"}

    response = client.post(
        "/internal/v1/agent/runs/stream",
        headers={"Authorization": "Bearer dev-token"},
        json=request,
    )

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "sessionId"]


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
            for index in range(11)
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
