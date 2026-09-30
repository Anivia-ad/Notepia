from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

MAX_NOTE_CONTENT_LENGTH = 16_000
MAX_HISTORY_MESSAGE_LENGTH = 8_000
MAX_PROMPT_CONTEXT_LENGTH = 40_000


class UserContext(BaseModel):
    user_id: int = Field(..., alias="userId")
    role: int = Field(..., ge=0, le=1)

    model_config = {"populate_by_name": True}


class NoteContext(BaseModel):
    note_id: int = Field(..., alias="noteId")
    title: str
    course_name: str = Field(..., alias="courseName")
    content: Annotated[
        str,
        Field(..., min_length=1, max_length=MAX_NOTE_CONTENT_LENGTH),
    ]

    model_config = {"populate_by_name": True}


class ConversationMessage(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    content: Annotated[
        str,
        Field(..., min_length=1, max_length=MAX_HISTORY_MESSAGE_LENGTH),
    ]


class AgentRunRequest(BaseModel):
    request_id: UUID = Field(..., alias="requestId")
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
    allowed_tools: list[str] = Field(..., alias="allowedTools")
    prompt_version: str = Field(..., alias="promptVersion", min_length=1)

    @field_validator("current_question")
    @classmethod
    def validate_question(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("currentQuestion must not be blank")
        return v

    @model_validator(mode="after")
    def validate_prompt_context_length(self) -> "AgentRunRequest":
        total_length = (
            len(self.note.content)
            + sum(len(message.content) for message in self.conversation_history)
            + len(self.current_question)
        )
        if total_length > MAX_PROMPT_CONTEXT_LENGTH:
            raise ValueError(
                "note content, conversation history, and current question "
                "must fit within the prompt context limit"
            )
        return self

    model_config = {"populate_by_name": True}


class HealthResponse(BaseModel):
    status: str = "ok"
    app_name: str
    protocol_version: str
