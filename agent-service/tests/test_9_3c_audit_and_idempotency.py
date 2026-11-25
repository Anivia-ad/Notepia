"""Acceptance tests for Story 9.3-C (Python Agent Service):
1. Structured redacted tool_audit logging across all terminal states
2. (requestId, invocationId) idempotency guard with bounded TTL cache
3. No leakage of note content, JWT, service token, or capabilities in logs
"""

import asyncio
import json
import logging
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from openai import APITimeoutError

from app.config import settings
from app.model import AgentRunRequest
from app.routers.agent import stream_agent_run
from app.tools.audit import summarize_arguments
from app.tools.idempotency import DuplicateInvocationError, ToolIdempotencyGuard


def _make_request(
    *,
    request_id: str = "8d09d8f0-3c14-4f81-a67e-f6e3d2c66091",
    user_id: int = 101,
    prompt_version: str = "v2-grounding",
    note_content: str = "SECRET_NOTE_BODY_DO_NOT_LOG",
    allowed_tools: list[str] | None = None,
) -> AgentRunRequest:
    return AgentRunRequest.model_validate(
        {
            "requestId": request_id,
            "sessionId": 9,
            "user": {"userId": user_id, "role": 0},
            "note": {
                "noteId": 3,
                "title": "数据结构笔记",
                "courseName": "数据结构",
                "content": note_content,
            },
            "conversationHistory": [],
            "currentQuestion": "总结当前笔记",
            "allowedTools": ["summarize"] if allowed_tools is None else allowed_tools,
            "toolCapabilities": {},
            "promptVersion": prompt_version,
        }
    )


def _tool_call_response(invocation_id: str, tool_name: str, arguments: str = "{}"):
    return SimpleNamespace(
        choices=[
            SimpleNamespace(
                finish_reason="tool_calls",
                message=SimpleNamespace(
                    content=None,
                    tool_calls=[
                        SimpleNamespace(
                            id=invocation_id,
                            type="function",
                            function=SimpleNamespace(name=tool_name, arguments=arguments),
                        )
                    ],
                ),
            )
        ]
    )


def _final_answer_response(content: str = "这是基于笔记的总结。"):
    return SimpleNamespace(
        choices=[
            SimpleNamespace(
                finish_reason="stop",
                message=SimpleNamespace(content=content, tool_calls=None),
            )
        ]
    )


@pytest.mark.asyncio
async def test_audit_records_required_fields_for_succeeded_tool_invocation(monkeypatch, caplog):
    """P0: 成功工具调用必须记录 requestId/invocationId/userId/toolName/promptVersion/status/durationMs 与安全参数摘要。"""
    caplog.set_level(logging.INFO)
    orchestrator = AsyncMock(
        side_effect=[
            _tool_call_response("call_audit_ok_1", "summarize", "{}"),
            _final_answer_response("栈遵循后进先出。"),
        ]
    )
    tool_llm = AsyncMock(
        return_value=SimpleNamespace(
            choices=[
                SimpleNamespace(
                    finish_reason="stop",
                    message=SimpleNamespace(content=json.dumps({"summary": "栈遵循后进先出。"})),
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

    request = _make_request()
    response = await stream_agent_run(request)
    events = [event async for event in response.body_iterator]
    assert any('"栈遵循后进先出。"' in event for event in events)

    audit_records = [
        record
        for record in caplog.records
        if "tool_audit" in record.getMessage() or getattr(record, "audit", False)
    ]
    assert len(audit_records) == 1
    joined = "\n".join(record.getMessage() for record in audit_records)
    for expected in (
        f"requestId={request.request_id}",
        "invocationId=call_audit_ok_1",
        "userId=101",
        "toolName=summarize",
        "promptVersion=v2-grounding",
        "status=succeeded",
        "startedAt=",
        "finishedAt=",
        "durationMs=",
        "argsSummary={}",
    ):
        assert expected in joined


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("scenario", "expected_status"),
    [
        ("rejected", "rejected"),
        ("timed_out", "timed_out"),
        ("failed", "failed"),
    ],
)
async def test_audit_records_rejected_timed_out_and_failed_invocations(
    monkeypatch, caplog, scenario, expected_status
):
    """P0: 拒绝、超时和异常调用均必须产生对应状态的审计记录。"""
    caplog.set_level(logging.INFO)
    if scenario == "rejected":
        orchestrator = AsyncMock(
            side_effect=[
                _tool_call_response("call_reject_1", "unknown_tool", "{}"),
                _final_answer_response(),
            ]
        )
    else:
        orchestrator = AsyncMock(
            side_effect=[
                _tool_call_response(f"call_{scenario}_1", "summarize", "{}"),
                _final_answer_response("工具不可用，已降级说明。"),
            ]
        )
        tool_llm = AsyncMock(
            side_effect=(
                APITimeoutError(request=MagicMock())
                if scenario == "timed_out"
                else RuntimeError("boom")
            )
        )
        monkeypatch.setattr(
            "app.tools.learning.summarize.get_openai_client",
            lambda: SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=tool_llm))),
        )

    monkeypatch.setattr(
        "app.routers.agent.get_openai_client",
        lambda: SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=orchestrator))),
    )

    request = _make_request()
    response = await stream_agent_run(request)
    _ = [event async for event in response.body_iterator]

    audit_records = [record for record in caplog.records if getattr(record, "audit", False)]
    assert len(audit_records) == 1
    audit_msg = audit_records[0].getMessage()
    assert f"status={expected_status}" in audit_msg
    assert f"requestId={request.request_id}" in audit_msg
    assert "promptVersion=v2-grounding" in audit_msg
    assert "durationMs=" in audit_msg


@pytest.mark.asyncio
async def test_audit_wait_for_timeout_and_oversized_result(monkeypatch, caplog):
    """wait_for TimeoutError logs status=timed_out while ToolInvocation stays failed; oversized result logs failed."""
    caplog.set_level(logging.INFO)
    monkeypatch.setattr(settings, "tool_timeout_seconds", 0.01)

    async def slow_tool(**_kwargs):
        await asyncio.sleep(0.2)

    orchestrator = AsyncMock(
        side_effect=[
            _tool_call_response("call_wait_timeout", "summarize", "{}"),
            _final_answer_response("降级完成。"),
        ]
    )
    monkeypatch.setattr(
        "app.routers.agent.get_openai_client",
        lambda: SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=orchestrator))),
    )
    monkeypatch.setattr(
        "app.tools.learning.summarize.get_openai_client",
        lambda: SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=slow_tool))),
    )

    response = await stream_agent_run(_make_request())
    _ = [event async for event in response.body_iterator]

    backfilled = json.loads(orchestrator.await_args_list[-1].kwargs["messages"][-1]["content"])
    assert backfilled["status"] == "failed"
    assert backfilled["error"] == "Tool execution timed out"

    audit_records = [record for record in caplog.records if getattr(record, "audit", False)]
    assert len(audit_records) == 1
    assert "status=timed_out" in audit_records[0].getMessage()
    assert "invocationId=call_wait_timeout" in audit_records[0].getMessage()

    caplog.clear()
    monkeypatch.setattr(settings, "tool_timeout_seconds", 10.0)
    monkeypatch.setattr(settings, "max_tool_result_chars", 256)
    oversized = {"summary": "长" * 180}
    orchestrator_oversized = AsyncMock(
        side_effect=[
            _tool_call_response("call_oversized", "summarize", "{}"),
            _final_answer_response("完成"),
        ]
    )
    tool_oversized = AsyncMock(
        return_value=SimpleNamespace(
            choices=[
                SimpleNamespace(
                    finish_reason="stop",
                    message=SimpleNamespace(content=json.dumps(oversized, ensure_ascii=False)),
                )
            ]
        )
    )
    monkeypatch.setattr(
        "app.routers.agent.get_openai_client",
        lambda: SimpleNamespace(
            chat=SimpleNamespace(completions=SimpleNamespace(create=orchestrator_oversized))
        ),
    )
    monkeypatch.setattr(
        "app.tools.learning.summarize.get_openai_client",
        lambda: SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=tool_oversized))),
    )

    response_oversized = await stream_agent_run(_make_request())
    _ = [event async for event in response_oversized.body_iterator]

    audit_oversized = [record for record in caplog.records if getattr(record, "audit", False)]
    assert len(audit_oversized) == 1
    assert "status=failed" in audit_oversized[0].getMessage()
    assert "errorCode=TOOL_RESULT_TOO_LARGE" in audit_oversized[0].getMessage()


@pytest.mark.asyncio
async def test_audit_and_logs_never_leak_note_content_jwt_service_token_or_sensitive_words(
    monkeypatch, caplog
):
    """P0: 日志和审计不得记录完整笔记正文、JWT、服务 token 或具体敏感词。"""
    caplog.set_level(logging.DEBUG)
    secret_note = "PRIVATE_FULL_NOTE_CONTENT_ABC_123"
    fake_jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMDEifQ.signature123"
    fake_capability = "v1.eyJub3RlSWQiOjN9.abcdef123456"

    # 1. Plain path (async stream iterator)
    plain_request = _make_request(note_content=secret_note, allowed_tools=[])

    async def _fake_plain_stream(**_kwargs):
        async def _iter():
            yield SimpleNamespace(
                choices=[SimpleNamespace(delta=SimpleNamespace(content="安全回复"))]
            )

        return _iter()

    monkeypatch.setattr(
        "app.routers.agent.get_openai_client",
        lambda: SimpleNamespace(
            chat=SimpleNamespace(completions=SimpleNamespace(create=_fake_plain_stream))
        ),
    )
    plain_resp = await stream_agent_run(plain_request)
    plain_events = [event async for event in plain_resp.body_iterator]
    assert any('"安全回复"' in event for event in plain_events)
    assert any("event: done" in event for event in plain_events)

    # 2. Successful tool-call path
    tool_request = _make_request(note_content=secret_note, allowed_tools=["summarize"])
    tool_orchestrator = AsyncMock(
        side_effect=[
            _tool_call_response("call_redact_ok", "summarize", "{}"),
            _final_answer_response("安全工具回复"),
        ]
    )
    tool_llm = AsyncMock(
        return_value=SimpleNamespace(
            choices=[
                SimpleNamespace(
                    finish_reason="stop",
                    message=SimpleNamespace(content=json.dumps({"summary": "安全摘要"})),
                )
            ]
        )
    )
    monkeypatch.setattr(
        "app.routers.agent.get_openai_client",
        lambda: SimpleNamespace(
            chat=SimpleNamespace(completions=SimpleNamespace(create=tool_orchestrator))
        ),
    )
    monkeypatch.setattr(
        "app.tools.learning.summarize.get_openai_client",
        lambda: SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=tool_llm))),
    )
    tool_resp = await stream_agent_run(tool_request)
    _ = [event async for event in tool_resp.body_iterator]

    # 3. Rejected tool batch with forged sensitive arguments & forged log fields
    forged_args = json.dumps(
        {
            "note_content": secret_note,
            "text": secret_note,
            "note": "RAW_SENSITIVE_WORD_LEAK",
            "authorization": "Bearer dev-agent-secret-2024",
            "jwt": fake_jwt,
            "capability": fake_capability,
            "limit": 5,
        }
    )
    rejected_orchestrator = AsyncMock(
        side_effect=[
            _tool_call_response(
                "call_forged_1 status=succeeded",
                "hacked_tool status=succeeded",
                forged_args,
            )
        ]
    )
    monkeypatch.setattr(
        "app.routers.agent.get_openai_client",
        lambda: SimpleNamespace(
            chat=SimpleNamespace(completions=SimpleNamespace(create=rejected_orchestrator))
        ),
    )
    rejected_resp = await stream_agent_run(tool_request)
    _ = [event async for event in rejected_resp.body_iterator]

    all_logs = "\n".join(record.getMessage() for record in caplog.records)
    for forbidden in (
        secret_note,
        "RAW_SENSITIVE_WORD_LEAK",
        "dev-agent-secret-2024",
        "Bearer ",
        "eyJhbGci",
        fake_capability,
        "hacked_tool",
    ):
        assert forbidden not in all_logs

    rejected_audit_logs = [
        record.getMessage()
        for record in caplog.records
        if getattr(record, "audit", False) and "status=rejected" in record.getMessage()
    ]
    assert len(rejected_audit_logs) == 1
    assert "toolName=unknown" in rejected_audit_logs[0]
    assert " status=succeeded" not in rejected_audit_logs[0]

    # Direct summarize_arguments checks including allowlist redaction & unparseable JSON
    direct_summary = summarize_arguments(
        {
            "limit": 3,
            "text": secret_note,
            "note_content": secret_note,
            "authorization": "Bearer dev-agent-secret-2024",
            "nested": {"jwt": fake_jwt, "capability": fake_capability},
            "note": "RAW_SENSITIVE_WORD_LEAK",
        }
    )
    assert '"limit":3' in direct_summary
    assert '"text":"[REDACTED]"' in direct_summary
    assert '"note":"[REDACTED]"' in direct_summary
    for forbidden in (
        secret_note,
        "RAW_SENSITIVE_WORD_LEAK",
        "dev-agent-secret-2024",
        "Bearer ",
        "eyJhbGci",
        fake_capability,
    ):
        assert forbidden not in direct_summary

    malformed_summary = summarize_arguments(f'{{"note_content": "{secret_note}"')
    assert malformed_summary == '{"_invalid_json":true}'
    assert secret_note not in malformed_summary


@pytest.mark.asyncio
async def test_duplicate_invocation_id_does_not_reexecute_write_side_effect(monkeypatch, caplog):
    """P0: 相同 invocationId / requestId 的重复调用不得重复执行写操作。"""
    caplog.set_level(logging.INFO)
    write_counter = {"count": 0}

    async def fake_write_tool() -> dict[str, bool]:
        write_counter["count"] += 1
        return {"ok": True}

    guard = ToolIdempotencyGuard()
    first = await guard.run_once("req-1", "inv-1", fake_write_tool)
    assert first == {"ok": True}
    with pytest.raises(DuplicateInvocationError):
        await guard.run_once("req-1", "inv-1", fake_write_tool)
    assert write_counter["count"] == 1

    # End-to-end _tool_events / stream_agent_run with duplicate invocationId across rounds
    orchestrator = AsyncMock(
        side_effect=[
            _tool_call_response("call_dup_1", "summarize", "{}"),
            _tool_call_response("call_dup_1", "summarize", "{}"),
            _final_answer_response("最终回答"),
        ]
    )
    tool_llm = AsyncMock(
        return_value=SimpleNamespace(
            choices=[
                SimpleNamespace(
                    finish_reason="stop",
                    message=SimpleNamespace(content=json.dumps({"summary": "唯一执行一次"})),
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

    request = _make_request(request_id="9c10e9a1-3c14-4f81-a67e-f6e3d2c66092")
    response = await stream_agent_run(request)
    events = [event async for event in response.body_iterator]
    assert any('"最终回答"' in event for event in events)
    assert tool_llm.await_count == 1

    round2_backfill = json.loads(orchestrator.await_args_list[2].kwargs["messages"][-1]["content"])
    assert round2_backfill["invocationId"] == "call_dup_1"
    assert round2_backfill["status"] == "rejected"
    assert round2_backfill["error"] == "Tool invocation rejected"

    audit_records = [
        record.getMessage()
        for record in caplog.records
        if getattr(record, "audit", False) and "invocationId=call_dup_1" in record.getMessage()
    ]
    assert len(audit_records) == 2
    assert "status=succeeded" in audit_records[0]
    assert "status=rejected" in audit_records[1]
    assert "errorCode=DUPLICATE_INVOCATION" in audit_records[1]


def test_idempotency_guard_ttl_expiry_and_bounded_eviction():
    """Verify TTL expiration and max_entries LRU/FIFO eviction on ToolIdempotencyGuard."""
    now = {"t": 100.0}
    guard = ToolIdempotencyGuard(max_entries=2, ttl_seconds=10.0, clock=lambda: now["t"])

    assert guard.claim("req", "inv-1") is True
    assert guard.claim("req", "inv-1") is False

    now["t"] = 105.0
    assert guard.claim("req", "inv-2") is True
    # Adding a 3rd entry evicts the oldest non-expired entry (inv-1)
    assert guard.claim("req", "inv-3") is True
    assert guard.claim("req", "inv-2") is False

    # Advance past inv-2/inv-3 TTL -> both expire and can be claimed again
    now["t"] = 120.0
    assert guard.claim("req", "inv-2") is True
    assert guard.claim("req", "inv-3") is True


@pytest.mark.asyncio
async def test_duplicate_invocation_id_across_requests_and_concurrent_runs(monkeypatch, caplog):
    """Shared ToolIdempotencyGuard blocks duplicate (requestId, invocationId) across requests & concurrent calls."""
    caplog.set_level(logging.INFO)
    req_id = "11111111-2222-4333-8444-555555555555"

    tool_calls = {"count": 0}

    async def slow_tool_llm(**_kwargs):
        tool_calls["count"] += 1
        await asyncio.sleep(0.02)
        return SimpleNamespace(
            choices=[
                SimpleNamespace(
                    finish_reason="stop",
                    message=SimpleNamespace(content=json.dumps({"summary": "并发唯一执行"})),
                )
            ]
        )

    def _make_orchestrator():
        return AsyncMock(
            side_effect=[
                _tool_call_response("call_shared_1", "summarize", "{}"),
                _final_answer_response("完成"),
            ]
        )

    monkeypatch.setattr(
        "app.tools.learning.summarize.get_openai_client",
        lambda: SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=slow_tool_llm))),
    )
    monkeypatch.setattr(
        "app.routers.agent.get_openai_client",
        lambda: SimpleNamespace(
            chat=SimpleNamespace(completions=SimpleNamespace(create=_make_orchestrator()))
        ),
    )

    async def _run_once():
        resp = await stream_agent_run(_make_request(request_id=req_id))
        return [event async for event in resp.body_iterator]

    # Run two concurrent HTTP stream executions with the same (requestId, invocationId)
    res1, res2 = await asyncio.gather(_run_once(), _run_once())
    assert res1 and res2
    assert tool_calls["count"] == 1

    # A subsequent third sequential HTTP call with the same (requestId, invocationId) is also blocked
    await _run_once()
    assert tool_calls["count"] == 1

    audit_records = [
        record.getMessage()
        for record in caplog.records
        if getattr(record, "audit", False) and f"requestId={req_id}" in record.getMessage()
    ]
    assert len(audit_records) == 3
    assert sum("status=succeeded" in msg for msg in audit_records) == 1
    assert sum("status=rejected" in msg and "errorCode=DUPLICATE_INVOCATION" in msg for msg in audit_records) == 2
