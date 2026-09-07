from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Campus Notes Agent Service"
    protocol_version: str = "v1"

    # 服务间认证，不转发/复用前端 JWT
    agent_service_token: str = Field(default="", min_length=1)

    # Python 调模型的超时兜底（9.1 阶段为模拟流，暂未真正调用模型，先占位）
    model_timeout_seconds: float = Field(default=30.0, gt=0)

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8",
        validate_default=True,
        extra="ignore",
    )


settings = Settings()
