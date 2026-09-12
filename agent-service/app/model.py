from typing import Annotated

from pydantic import BaseModel, Field, field_validator

NonEmptyText = Annotated[str, Field(..., min_length=1)]


class UserContext(BaseModel):
    user_id: int = Field(..., alias="userId")
    role: int = Field(..., ge=0, le=1)

    model_config = {"populate_by_name": True}


class NoteContext(BaseModel):
    content: Annotated[str, Field(..., min_length=1)]

    model_config = {"populate_by_name": True}


class ConversationMessage(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    content: NonEmptyText


class AgentRunRequest(BaseModel):
    session_id: int = Field(..., alias="sessionId")
    user: UserContext
    note: NoteContext
    conversation_history: list[ConversationMessage] = Field(
        default_factory=list,
        alias="conversationHistory",
        max_length=10,
    )

    current_question: str = Field(
        ...,
        alias="currentQuestion",
        min_length=1,
        max_length=1000,
    )

    @field_validator("current_question")
    @classmethod
    def validate_question(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("currentQuestion must not be blank")
        return v

    model_config = {"populate_by_name": True}


class HealthResponse(BaseModel):
    status: str = "ok"
    app_name: str
    protocol_version: str
