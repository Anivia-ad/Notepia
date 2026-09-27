from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Campus Notes Agent Service"
    protocol_version: str = "v1"

    # 服务间认证，不转发/复用前端 JWT
    agent_service_token: str = Field(default="", min_length=1)

    # AI Configuration - 复用 Java 后端的讯飞星火 API 配置
    ai_base_url: str = Field(min_length=1)
    ai_api_key: str = Field(min_length=1)
    ai_model: str = Field(min_length=1)
    ai_temperature: float = Field(ge=0.0, le=2.0)


    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8",
        validate_default=True,
        extra="ignore",
    )


settings = Settings()
