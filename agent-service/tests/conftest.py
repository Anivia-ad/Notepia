import os

os.environ.setdefault("AGENT_SERVICE_TOKEN", "dev-agent-secret-2024")
os.environ.setdefault("AI_BASE_URL", "https://api.openai.com/v1")
os.environ.setdefault("AI_API_KEY", "test-key-for-unit-tests")
os.environ.setdefault("AI_MODEL", "gpt-4")

import pytest
from fastapi.testclient import TestClient

from app.client import init_openai_client
from app.main import app


@pytest.fixture(scope="session", autouse=True)
def init_test_client():
    """Initialize OpenAI client for tests."""
    init_openai_client(
        base_url=os.environ["AI_BASE_URL"],
        api_key=os.environ["AI_API_KEY"],
    )


@pytest.fixture
def client():
    """Test client fixture with initialized app."""
    return TestClient(app)
