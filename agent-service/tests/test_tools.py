import json
from copy import deepcopy
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from openai import APITimeoutError
from pydantic import ValidationError

from app.config import Settings
from app.model import ToolInvocation
from app.tools.base import (
    ToolArgumentError,
    ToolContext,
    ToolResultError,
    ToolTimeoutError,
)
from app.tools.learning.mindmap import MindmapTool
from app.tools.learning.quiz import QuizTool
from app.tools.learning.summarize import SummarizeTool

QUIZ = {
    "questions": [
        {
            "question": f"第 {index} 题：栈的弹出顺序？",
            "options": {"A": "后进先出", "B": "先进先出", "C": "随机", "D": "排序"},
            "answer": "A",
        }
        for index in range(3)
    ]
}


@pytest.fixture
def context():
    return ToolContext(
        request_id="8d09d8f0-3c14-4f81-a67e-f6e3d2c66091",
        user_id=1,
        note_id=3,
        session_id=9,
        note_title="栈和队列",
        course_name="数据结构",
        note_content=('# 中文栈\n引用："后进先出"\\\n' * 500) + "正文末尾",
    )


def mock_tool_provider(monkeypatch, tool, content, finish_reason="stop"):
    create = AsyncMock(
        return_value=SimpleNamespace(
            choices=[SimpleNamespace(
                finish_reason=finish_reason,
                message=SimpleNamespace(content=content),
            )]
        )
    )
    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    monkeypatch.setattr(f"{type(tool).__module__}.get_openai_client", lambda: client)
    return create

@pytest.mark.asyncio
async def test_provider_timeout_is_exposed_as_tool_timeout(monkeypatch, context):
    tool = SummarizeTool()
    create = mock_tool_provider(monkeypatch, tool, '{"summary":"unused"}')
    create.side_effect = APITimeoutError(request=MagicMock())

    with pytest.raises(ToolTimeoutError):
        await tool.execute(context, {})



@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("tool", "result"),
    [
        (SummarizeTool(), {"summary": "栈遵循后进先出。"}),
        (QuizTool(), QUIZ),
        (MindmapTool(), {"markdown": "# 栈和队列\n## 栈\n### 后进先出"}),
    ],
)
async def test_learning_results_use_only_complete_server_note(monkeypatch, context, tool, result):
    create = mock_tool_provider(monkeypatch, tool, json.dumps(result, ensure_ascii=False))
    output = await tool.execute(context, {})
    assert output.model_dump() == result
    prompt = create.await_args.kwargs["messages"][1]["content"]
    assert prompt.split("<note>\n", 1)[1].rsplit("\n</note>", 1)[0] == context.note_content


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("tool", "result"),
    [
        (SummarizeTool(), {"summary": "PRIVATE_TOOL_COMPLETION"}),
        (QuizTool(), QUIZ),
        (MindmapTool(), {"markdown": "# PRIVATE_TOOL_COMPLETION"}),
    ],
)
@pytest.mark.parametrize("finish_reason", ["length", "content_filter", "tool_calls", None])
async def test_incomplete_learning_completion_rejects_even_valid_json(
    monkeypatch, context, tool, result, finish_reason
):
    mock_tool_provider(
        monkeypatch, tool, json.dumps(result), finish_reason=finish_reason
    )
    with pytest.raises(ToolResultError):
        await tool.execute(context, {})


@pytest.mark.asyncio
@pytest.mark.parametrize("tool", [SummarizeTool(), QuizTool(), MindmapTool()])
async def test_model_cannot_replace_server_note(monkeypatch, context, tool):
    create = mock_tool_provider(monkeypatch, tool, "should never be used")
    with pytest.raises(ToolArgumentError):
        await tool.execute(context, {"note_content": "模型伪造的正文"})
    create.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("tool", "content"),
    [
        (SummarizeTool(), '{"summary":"   "}'),
        (SummarizeTool(), '{"summary":123}'),
        (SummarizeTool(), '{"summary":"正文","raw_content":"secret"}'),
        (SummarizeTool(), '{"summary":"未闭合'),
        (SummarizeTool(), json.dumps({"summary": "x" * 201})),
        (MindmapTool(), '{"markdown":"\\n "}'),
        (MindmapTool(), '{"raw_content":"secret"}'),
        (QuizTool(), "not JSON; private provider error"),
        (QuizTool(), '{"questions":[]}'),
    ],
)
async def test_invalid_learning_output_never_becomes_a_success(monkeypatch, context, tool, content):
    mock_tool_provider(monkeypatch, tool, content)
    with pytest.raises(ToolResultError):
        await tool.execute(context, {})


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "invalid",
    [
        "two",
        "four",
        "missing_option",
        "extra_option",
        "blank_option",
        "duplicate_option",
        "multiple_answers",
        "invalid_answer",
    ],
)
async def test_quiz_enforces_question_and_answer_boundaries(monkeypatch, context, invalid):
    result = deepcopy(QUIZ)
    first = result["questions"][0]
    if invalid == "two":
        result["questions"].pop()
    elif invalid == "four":
        result["questions"].append(deepcopy(first))
    elif invalid == "missing_option":
        del first["options"]["D"]
    elif invalid == "extra_option":
        first["options"]["E"] = "第五项"
    elif invalid == "blank_option":
        first["options"]["A"] = " "
    elif invalid == "duplicate_option":
        first["options"]["B"] = first["options"]["A"]
    elif invalid == "multiple_answers":
        first["answer"] = ["A", "B"]
    else:
        first["answer"] = "E"

    mock_tool_provider(monkeypatch, QuizTool(), json.dumps(result))
    with pytest.raises(ToolResultError):
        await QuizTool().execute(context, {})


@pytest.mark.parametrize("status", ["requested", "running", "succeeded", "rejected", "failed"])
def test_invocation_state_controls_error_and_result(status):
    payload = {"invocationId": "call-1", "toolName": "summarize", "arguments": {}, "status": status}
    if status == "succeeded":
        payload["result"] = {"summary": "安全结果"}
    elif status in {"rejected", "failed"}:
        payload["error"] = "Tool invocation rejected"
    invocation = ToolInvocation.model_validate(payload)
    serialized = invocation.model_dump(by_alias=True)
    assert serialized["toolProtocolVersion"] == "v1"
    assert {"invocationId", "toolName", "arguments", "status", "error", "result"} <= serialized.keys()
    if status == "succeeded":
        payload["error"] = "Tool result unavailable"
    else:
        payload["result"] = {"summary": "不允许的混合状态"}
    with pytest.raises(ValidationError):
        ToolInvocation.model_validate(payload)


@pytest.mark.parametrize("status", ["succeeded", "rejected", "failed"])
def test_terminal_invocation_requires_its_result_or_error(status):
    with pytest.raises(ValidationError):
        ToolInvocation.model_validate({
            "invocationId": "call-1", "toolName": "summarize",
            "arguments": {}, "status": status,
        })


@pytest.mark.parametrize(
    "invalid",
    [
        {"toolProtocolVersion": "v2"},
        {"invocationId": " "},
        {"status": "unknown"},
        {"status": "failed", "error": "private exception"},
        {"result": {"markdown": "wrong result type"}},
        {"arguments": {"note_content": "forged"}},
    ],
)
def test_invocation_rejects_invalid_protocol_fields(invalid):
    payload = {
        "invocationId": "call-1", "toolName": "summarize", "arguments": {},
        "status": "succeeded", "result": {"summary": "安全结果"},
    }
    with pytest.raises(ValidationError):
        ToolInvocation.model_validate({**payload, **invalid})


def test_execution_limits_are_loaded_from_environment(monkeypatch):
    monkeypatch.setenv("MAX_TOOL_ROUNDS", "3")
    monkeypatch.setenv("TOOL_TIMEOUT_SECONDS", "2.5")
    monkeypatch.setenv("MAX_TOOL_RESULT_CHARS", "256")
    config = Settings(_env_file=None)
    assert (config.max_tool_rounds, config.tool_timeout_seconds, config.max_tool_result_chars) == (3, 2.5, 256)


@pytest.mark.parametrize(
    ("name", "value"),
    [("MAX_TOOL_ROUNDS", "0"), ("MAX_TOOL_ROUNDS", "6"),
     ("TOOL_TIMEOUT_SECONDS", "0"), ("TOOL_TIMEOUT_SECONDS", "11"),
     ("MAX_TOOL_RESULT_CHARS", "255"), ("MAX_TOOL_RESULT_CHARS", "16001")],
)
def test_execution_limits_cannot_exceed_safety_bounds(monkeypatch, name, value):
    monkeypatch.setenv(name, value)
    with pytest.raises(ValidationError):
        Settings(_env_file=None)


@pytest.mark.parametrize("value", ["0.99", "10.01"])
def test_java_callback_timeout_rejects_out_of_range_configuration(monkeypatch, value):
    monkeypatch.setenv("JAVA_TOOL_CALLBACK_TIMEOUT_SECONDS", value)
    with pytest.raises(ValidationError):
        Settings(_env_file=None)


def test_java_callback_configuration_loads_from_environment(monkeypatch):
    monkeypatch.setenv("JAVA_BACKEND_URL", "http://java.invalid:8080")
    monkeypatch.setenv("JAVA_TOOL_CALLBACK_TIMEOUT_SECONDS", "3")
    config = Settings(_env_file=None)
    assert config.java_backend_url == "http://java.invalid:8080"
    assert config.java_tool_callback_timeout_seconds == 3
