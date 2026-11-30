"""Tests for externalized prompt registry, HTTP 422 validation, and propagation."""

import json
import logging
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.prompts import (
    UnknownPromptVersionError,
    get_prompt_bundle,
    is_supported_prompt_version,
    list_prompt_versions,
)
from app.tools.base import ToolContext
from app.tools.learning.mindmap import MindmapTool
from app.tools.learning.quiz import QuizTool
from app.tools.learning.summarize import SummarizeTool

BASE_REQUEST = {
    "requestId": "8d09d8f0-3c14-4f81-a67e-f6e3d2c66091",
    "sessionId": 9,
    "user": {"userId": 101, "role": 0},
    "note": {
        "noteId": 3,
        "title": "栈和队列",
        "courseName": "数据结构",
        "content": "# 栈\n后进先出",
    },
    "conversationHistory": [],
    "currentQuestion": "总结笔记",
    "allowedTools": [],
    "toolCapabilities": {},
    "promptVersion": "v2-grounding",
}


def test_v2_grounding_loads_from_external_json_resource() -> None:
    json_path = Path(__file__).resolve().parents[1] / "app" / "prompts" / "v2-grounding.json"
    raw = json.loads(json_path.read_text(encoding="utf-8"))

    assert "v2-grounding" in list_prompt_versions()
    assert is_supported_prompt_version("v2-grounding") is True
    assert is_supported_prompt_version("v999-unknown") is False

    bundle = get_prompt_bundle("v2-grounding")
    assert bundle.version == "v2-grounding"
    assert bundle.agent.system == raw["agent"]["system"]
    assert bundle.agent.note_user_template == raw["agent"]["note_user_template"]
    for tool_name in ("summarize", "quiz", "mindmap"):
        assert bundle.tools[tool_name].system == raw["tools"][tool_name]["system"]
        assert bundle.tools[tool_name].user_template == raw["tools"][tool_name]["user_template"]

    with pytest.raises(UnknownPromptVersionError):
        get_prompt_bundle("v999-unknown")


@pytest.mark.parametrize("bad_version", ["v999-unknown", " v2-grounding ", "", "   "])
def test_unknown_prompt_version_returns_422_without_calling_llm(
    monkeypatch, bad_version: str
) -> None:
    mock_client = MagicMock()
    mock_client.chat.completions.create = AsyncMock()
    monkeypatch.setattr("app.routers.agent.get_openai_client", lambda: mock_client)

    client = TestClient(app)
    response = client.post(
        "/internal/v1/agent/runs/stream",
        json={**BASE_REQUEST, "promptVersion": bad_version},
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
    )

    assert response.status_code == 422
    mock_client.chat.completions.create.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("tool", "payload"),
    [
        (SummarizeTool(), {"summary": "栈遵循后进先出。"}),
        (
            QuizTool(),
            {
                "questions": [
                    {
                        "question": f"题{i}",
                        "options": {"A": "1", "B": "2", "C": "3", "D": "4"},
                        "answer": "A",
                    }
                    for i in range(3)
                ]
            },
        ),
        (MindmapTool(), {"markdown": "# 栈"}),
    ],
)
async def test_learning_tools_load_prompts_from_bundle(monkeypatch, tool, payload) -> None:
    create = AsyncMock(
        return_value=SimpleNamespace(
            choices=[
                SimpleNamespace(
                    finish_reason="stop",
                    message=SimpleNamespace(content=json.dumps(payload, ensure_ascii=False)),
                )
            ]
        )
    )
    monkeypatch.setattr(
        f"{type(tool).__module__}.get_openai_client",
        lambda: SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create))),
    )

    ctx = ToolContext(
        request_id=BASE_REQUEST["requestId"],
        user_id=101,
        note_id=3,
        session_id=9,
        note_title="栈和队列",
        course_name="数据结构",
        note_content="# 栈\n后进先出",
        prompt_version="v2-grounding",
    )
    await tool.execute(ctx, {})

    bundle = get_prompt_bundle("v2-grounding")
    sent_messages = create.await_args.kwargs["messages"]
    assert sent_messages[0] == {"role": "system", "content": bundle.tools[tool.name].system}
    assert sent_messages[1] == {
        "role": "user",
        "content": bundle.tools[tool.name].user_template.format(
            course_name=ctx.course_name,
            note_title=ctx.note_title,
            note_content=ctx.note_content,
        ),
    }


def test_prompt_version_propagates_to_agent_messages_tool_context_and_logs(
    monkeypatch, caplog
) -> None:
    caplog.set_level(logging.INFO)
    orchestrator = AsyncMock(
        side_effect=[
            SimpleNamespace(
                choices=[
                    SimpleNamespace(
                        finish_reason="tool_calls",
                        message=SimpleNamespace(
                            content=None,
                            tool_calls=[
                                SimpleNamespace(
                                    id="call_prompt_1",
                                    type="function",
                                    function=SimpleNamespace(name="summarize", arguments="{}"),
                                )
                            ],
                        ),
                    )
                ]
            ),
            SimpleNamespace(
                choices=[
                    SimpleNamespace(
                        finish_reason="stop",
                        message=SimpleNamespace(content="最终总结", tool_calls=None),
                    )
                ]
            ),
        ]
    )
    tool_llm = AsyncMock(
        return_value=SimpleNamespace(
            choices=[
                SimpleNamespace(
                    finish_reason="stop",
                    message=SimpleNamespace(content=json.dumps({"summary": "总结内容"})),
                )
            ]
        )
    )
    monkeypatch.setattr(
        "app.routers.agent.get_openai_client",
        lambda: SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=orchestrator))),
    )
    monkeypatch.setattr(
        "app.tools.learning.summarize.get_openai_client",
        lambda: SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=tool_llm))),
    )

    observed_contexts: list[ToolContext] = []
    original_execute = SummarizeTool.execute

    async def spy_execute(self, ctx: ToolContext, arguments):
        observed_contexts.append(ctx)
        return await original_execute(self, ctx, arguments)

    monkeypatch.setattr(SummarizeTool, "execute", spy_execute)

    client = TestClient(app)
    response = client.post(
        "/internal/v1/agent/runs/stream",
        json={**BASE_REQUEST, "allowedTools": ["summarize"]},
        headers={"Authorization": "Bearer dev-agent-secret-2024"},
    )

    assert response.status_code == 200
    assert 'data: "最终总结"' in response.text
    assert len(observed_contexts) == 1
    assert observed_contexts[0].prompt_version == "v2-grounding"

    bundle = get_prompt_bundle("v2-grounding")
    first_messages = orchestrator.await_args_list[0].kwargs["messages"]
    assert first_messages[0] == {"role": "system", "content": bundle.agent.system}
    assert first_messages[1] == {
        "role": "user",
        "content": bundle.agent.note_user_template.format(
            note_content=BASE_REQUEST["note"]["content"]
        ),
    }

    log_messages = "\n".join(record.getMessage() for record in caplog.records)
    assert "promptVersion=v2-grounding started" in log_messages
    assert "tool_audit" in log_messages
    assert "promptVersion=v2-grounding status=succeeded" in log_messages
