from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

MAX_NOTE_CONTENT_LENGTH = 16_000
MAX_HISTORY_MESSAGE_LENGTH = 8_000
MAX_PROMPT_CONTEXT_LENGTH = 40_000

TOOL_PROTOCOL_VERSION = "v1"
KNOWN_TOOL_NAMES = frozenset({"summarize", "quiz", "mindmap"})
ToolInvocationStatus = Literal[
    "requested",
    "running",
    "succeeded",
    "rejected",
    "failed",
]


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


class EmptyToolArguments(BaseModel):
    """Tool arguments are intentionally empty; note content comes from ToolContext."""

    model_config = ConfigDict(extra="forbid")


class SummaryResult(BaseModel):
    summary: str = Field(..., min_length=1, max_length=200)


    @field_validator("summary")
    @classmethod
    def normalize_summary(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("summary must not be blank")
        return value

    model_config = ConfigDict(extra="forbid")


class QuizQuestion(BaseModel):
    question: str = Field(..., min_length=1)
    options: dict[Literal["A", "B", "C", "D"], str]
    answer: Literal["A", "B", "C", "D"]

    @field_validator("question")
    @classmethod
    def normalize_question(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("question must not be blank")
        return value

    @field_validator("options")
    @classmethod
    def validate_options(cls, value: dict[str, str]) -> dict[str, str]:
        if set(value) != {"A", "B", "C", "D"}:
            raise ValueError("quiz options must contain exactly A, B, C and D")
        normalized = {key: option.strip() for key, option in value.items()}
        if any(not option for option in normalized.values()):
            raise ValueError("quiz options must not be blank")
        if len(set(normalized.values())) != len(normalized):
            raise ValueError("quiz options must be distinct")
        return normalized


    model_config = ConfigDict(extra="forbid")


class QuizResult(BaseModel):
    questions: list[QuizQuestion] = Field(..., min_length=3, max_length=3)

    model_config = ConfigDict(extra="forbid")


class MindmapResult(BaseModel):
    markdown: str = Field(..., min_length=1)

    @field_validator("markdown")
    @classmethod
    def normalize_markdown(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("markdown must not be blank")
        return value

    model_config = ConfigDict(extra="forbid")


class ToolInvocation(BaseModel):
    tool_protocol_version: Literal["v1"] = Field(
        default=TOOL_PROTOCOL_VERSION,
        alias="toolProtocolVersion",
    )
    invocation_id: str = Field(..., alias="invocationId", pattern=r"\S")
    tool_name: Literal["summarize", "quiz", "mindmap"] = Field(..., alias="toolName")
    arguments: EmptyToolArguments
    status: ToolInvocationStatus
    error: Literal[
        "Tool invocation rejected", "Tool result unavailable", "Tool execution timed out"
    ] | None = None
    result: SummaryResult | QuizResult | MindmapResult | None = None

    @model_validator(mode="after")
    def validate_safe_terminal_state(self) -> "ToolInvocation":
        if self.status == "succeeded":
            if self.result is None or self.error is not None:
                raise ValueError("succeeded invocation must contain only a result")
        elif self.status in {"rejected", "failed"}:
            if not self.error or self.result is not None:
                raise ValueError("rejected or failed invocation must contain only an error")
        elif self.error is not None or self.result is not None:
            raise ValueError("non-terminal invocation cannot contain error or result")

        expected_result = {
            "summarize": SummaryResult,
            "quiz": QuizResult,
            "mindmap": MindmapResult,
        }[self.tool_name]
        if self.result is not None and not isinstance(self.result, expected_result):
            raise ValueError("tool result does not match its tool name")
        return self

    model_config = ConfigDict(populate_by_name=True, extra="forbid")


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
    allowed_tools: list[Annotated[str, Field(strict=True, pattern=r"\S")]] = Field(
        ..., alias="allowedTools", strict=True
    )
    prompt_version: str = Field(..., alias="promptVersion", min_length=1)

    @field_validator("current_question")
    @classmethod
    def validate_question(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("currentQuestion must not be blank")
        return value

    @field_validator("allowed_tools")
    @classmethod
    def validate_and_dedupe_allowed_tools(cls, value: list[str]) -> list[str]:
        if any(name not in KNOWN_TOOL_NAMES for name in value):
            raise ValueError("allowedTools contains an unknown tool")
        return list(dict.fromkeys(value))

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
