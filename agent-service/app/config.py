from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Campus Notes Agent Service"
    protocol_version: str = "v1"

    # 服务间认证，不转发/复用前端 JWT
    agent_service_token: str = Field(default="", min_length=1)
    java_backend_url: str = Field(default="http://localhost:8080", min_length=1)
    java_tool_callback_timeout_seconds: float = Field(default=5.0, ge=1.0, le=10.0)

    # OpenAI-compatible API configuration
    ai_base_url: str = Field(min_length=1)
    ai_api_key: str = Field(min_length=1)
    ai_model: str = Field(min_length=1)
    ai_temperature: float = Field(ge=0.0, le=2.0)

    # Agent tool execution limits
    max_tool_rounds: int = Field(default=5, ge=1, le=5)
    tool_timeout_seconds: float = Field(default=10.0, gt=0.0, le=10.0)
    max_tool_result_chars: int = Field(default=8_000, ge=256, le=16_000)

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8",
        validate_default=True,
        extra="ignore",
    )


settings = Settings()
