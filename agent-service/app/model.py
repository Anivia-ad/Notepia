from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.capability import (
    BUSINESS_TOOL_NAME,
    canonical_uuid,
    validate_capability_binding,
)

MAX_NOTE_CONTENT_LENGTH = 16_000
MAX_HISTORY_MESSAGE_LENGTH = 8_000
MAX_PROMPT_CONTEXT_LENGTH = 40_000

TOOL_PROTOCOL_VERSION = "v1"
KNOWN_TOOL_NAMES = frozenset({"summarize", "quiz", "mindmap", BUSINESS_TOOL_NAME})
ToolInvocationStatus = Literal[
    "requested",
    "running",
    "succeeded",
    "rejected",
    "failed",
]


class UserContext(BaseModel):
    user_id: int = Field(..., alias="userId", strict=True, gt=0)
    role: int = Field(..., strict=True, ge=0, le=1)

    model_config = {"populate_by_name": True}


class NoteContext(BaseModel):
    note_id: int = Field(..., alias="noteId", strict=True, gt=0)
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


class ReadSessionContextArguments(BaseModel):
    limit: int = Field(..., strict=True, ge=1, le=10)

    model_config = ConfigDict(extra="forbid", strict=True)


class SessionContextMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str

    model_config = ConfigDict(extra="forbid", strict=True)


class SessionContextResult(BaseModel):
    messages: list[SessionContextMessage] = Field(..., max_length=10)

    model_config = ConfigDict(extra="forbid", strict=True)


class AgentToolUserContext(BaseModel):
    user_id: int = Field(..., alias="userId", gt=0)
    role: int = Field(..., ge=0, le=1)

    model_config = ConfigDict(populate_by_name=False, extra="forbid", strict=True)


class AgentToolNoteContext(BaseModel):
    note_id: int = Field(..., alias="noteId", gt=0)

    model_config = ConfigDict(populate_by_name=False, extra="forbid", strict=True)


class AgentToolSessionContext(BaseModel):
    session_id: int = Field(..., alias="sessionId", gt=0)

    model_config = ConfigDict(populate_by_name=False, extra="forbid", strict=True)


class AgentToolContext(BaseModel):
    user: AgentToolUserContext
    note: AgentToolNoteContext
    session: AgentToolSessionContext

    model_config = ConfigDict(extra="forbid", strict=True)


class AgentToolRequest(BaseModel):
    tool_protocol_version: Literal["v1"] = Field(..., alias="toolProtocolVersion")
    request_id: str = Field(..., alias="requestId")
    invocation_id: str = Field(
        ..., alias="invocationId", min_length=1, max_length=128, pattern=r"^[\x21-\x7e]+$"
    )
    tool_name: Literal["read_session_context"] = Field(..., alias="toolName")
    capability: str = Field(..., min_length=1)
    context: AgentToolContext
    arguments: ReadSessionContextArguments

    @field_validator("request_id")
    @classmethod
    def validate_request_id(cls, value: str) -> str:
        return canonical_uuid(value)

    @model_validator(mode="after")
    def validate_capability(self) -> "AgentToolRequest":
        validate_capability_binding(
            self.capability, request_id=self.request_id,
            user_id=self.context.user.user_id, role=self.context.user.role,
            note_id=self.context.note.note_id, session_id=self.context.session.session_id,
            tool_name=self.tool_name,
        )
        return self

    model_config = ConfigDict(populate_by_name=False, extra="forbid", strict=True)


class AgentToolResponse(BaseModel):
    tool_protocol_version: Literal["v1"] = Field(..., alias="toolProtocolVersion")
    request_id: str = Field(..., alias="requestId")
    invocation_id: str = Field(
        ..., alias="invocationId", min_length=1, max_length=128, pattern=r"^[\x21-\x7e]+$"
    )
    tool_name: Literal["read_session_context"] = Field(..., alias="toolName")
    status: Literal["succeeded"]
    error: None
    result: SessionContextResult

    @field_validator("request_id")
    @classmethod
    def validate_request_id(cls, value: str) -> str:
        return canonical_uuid(value)

    model_config = ConfigDict(populate_by_name=False, extra="forbid", strict=True)


class ToolInvocation(BaseModel):
    tool_protocol_version: Literal["v1"] = Field(
        default=TOOL_PROTOCOL_VERSION,
        alias="toolProtocolVersion",
    )
    invocation_id: str = Field(..., alias="invocationId", pattern=r"\S")
    tool_name: Literal["summarize", "quiz", "mindmap", "read_session_context"] = Field(
        ..., alias="toolName"
    )
    arguments: EmptyToolArguments | ReadSessionContextArguments
    status: ToolInvocationStatus
    error: Literal[
        "Tool invocation rejected", "Tool result unavailable", "Tool execution timed out"
    ] | None = None
    result: SummaryResult | QuizResult | MindmapResult | SessionContextResult | None = None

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
            "read_session_context": SessionContextResult,
        }[self.tool_name]
        if self.result is not None and not isinstance(self.result, expected_result):
            raise ValueError("tool result does not match its tool name")
        expected_arguments = (
            ReadSessionContextArguments
            if self.tool_name == BUSINESS_TOOL_NAME else EmptyToolArguments
        )
        if not isinstance(self.arguments, expected_arguments):
            # Pydantic converts ValueError into the protocol's safe validation failure.
            raise ValueError("tool arguments do not match its tool name")  # noqa: TRY004
        return self

    model_config = ConfigDict(populate_by_name=True, extra="forbid")


class AgentRunRequest(BaseModel):
    request_id: UUID = Field(..., alias="requestId")
    session_id: int = Field(..., alias="sessionId", strict=True, gt=0)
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
    tool_capabilities: dict[
        Annotated[str, Field(strict=True)],
        Annotated[str, Field(strict=True, min_length=1, pattern=r"\S")],
    ] = Field(..., alias="toolCapabilities", strict=True)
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

    @field_validator("request_id", mode="before")
    @classmethod
    def validate_canonical_request_id(cls, value: str | UUID) -> str | UUID:
        canonical_uuid(str(value))
        return value

    @model_validator(mode="after")
    def validate_tool_capabilities(self) -> "AgentRunRequest":
        if not set(self.tool_capabilities).issubset(self.allowed_tools):
            raise ValueError("toolCapabilities keys must be allowed tools")
        if BUSINESS_TOOL_NAME in self.allowed_tools:
            capability = self.tool_capabilities.get(BUSINESS_TOOL_NAME)
            if not capability:
                raise ValueError("business tool capability is required")
            validate_capability_binding(
                capability, request_id=str(self.request_id), user_id=self.user.user_id,
                role=self.user.role, note_id=self.note.note_id, session_id=self.session_id,
            )
        return self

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
