import os

import pytest

# 测试不依赖本机 .env 或真实服务凭据。
os.environ.update(
    AGENT_SERVICE_TOKEN="dev-agent-secret-2024",
    AI_BASE_URL="https://provider.invalid/v1",
    AI_API_KEY="test-key-for-unit-tests",
    AI_MODEL="test-model",
    AI_TEMPERATURE="0.2",
    MAX_TOOL_ROUNDS="5",
    TOOL_TIMEOUT_SECONDS="10",
    MAX_TOOL_RESULT_CHARS="8000",
)


@pytest.fixture(autouse=True)
def _reset_shared_idempotency_guard():
    from app.tools.idempotency import reset_idempotency_guard

    reset_idempotency_guard()
    yield
    reset_idempotency_guard()
