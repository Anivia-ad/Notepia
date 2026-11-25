from collections.abc import Callable
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.capability import (
    BUSINESS_TOOL_NAME,
    canonical_uuid,
    validate_capability_binding,
)
from app.prompts.registry import is_supported_prompt_version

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


def _strip_non_blank(field_name: str) -> Callable[[str], str]:
    def _validate(value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError(f"{field_name} must not be blank")
        return stripped

    return _validate


class SummaryResult(BaseModel):
    summary: Annotated[
        str,
        Field(..., min_length=1, max_length=200),
        AfterValidator(_strip_non_blank("summary")),
    ]

    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)


class QuizQuestion(BaseModel):
    question: Annotated[
        str,
        Field(..., min_length=1),
        AfterValidator(_strip_non_blank("question")),
    ]
    options: dict[Literal["A", "B", "C", "D"], str]
    answer: Literal["A", "B", "C", "D"]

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


    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)


class QuizResult(BaseModel):
    questions: list[QuizQuestion] = Field(..., min_length=3, max_length=3)

    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)


class MindmapResult(BaseModel):
    markdown: Annotated[
        str,
        Field(..., min_length=1),
        AfterValidator(_strip_non_blank("markdown")),
    ]

    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)


class ReadSessionContextArguments(BaseModel):
    limit: int = Field(..., strict=True, ge=1, le=10)

    model_config = ConfigDict(extra="forbid", strict=True)


class SessionContextMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str

    model_config = ConfigDict(extra="forbid", strict=True, hide_input_in_errors=True)


class SessionContextResult(BaseModel):
    messages: list[SessionContextMessage] = Field(..., max_length=10)

    model_config = ConfigDict(extra="forbid", strict=True, hide_input_in_errors=True)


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


_STATUS_PAYLOAD_EXPECTATIONS: dict[str, tuple[bool, bool, str]] = {
    "succeeded": (True, False, "succeeded invocation must contain only a result"),
    "rejected": (False, True, "rejected or failed invocation must contain only an error"),
    "failed": (False, True, "rejected or failed invocation must contain only an error"),
    "requested": (False, False, "non-terminal invocation cannot contain error or result"),
    "running": (False, False, "non-terminal invocation cannot contain error or result"),
}
_TOOL_RESULT_MODELS: dict[str, type[BaseModel]] = {
    "summarize": SummaryResult,
    "quiz": QuizResult,
    "mindmap": MindmapResult,
    BUSINESS_TOOL_NAME: SessionContextResult,
}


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

    def _validate_status_payload_exclusivity(self) -> None:
        expect_result, expect_error, message = _STATUS_PAYLOAD_EXPECTATIONS[self.status]
        has_result = self.result is not None
        has_error = self.error is not None
        if has_result is not expect_result or has_error is not expect_error:
            raise ValueError(message)

    def _validate_tool_contract_types(self) -> None:
        expected_result = _TOOL_RESULT_MODELS[self.tool_name]
        if self.result is not None and not isinstance(self.result, expected_result):
            raise ValueError("tool result does not match its tool name")
        expected_arguments = (
            ReadSessionContextArguments
            if self.tool_name == BUSINESS_TOOL_NAME
            else EmptyToolArguments
        )
        if not isinstance(self.arguments, expected_arguments):
            # Pydantic converts ValueError into the protocol's safe validation failure.
            raise ValueError("tool arguments do not match its tool name")  # noqa: TRY004

    @model_validator(mode="after")
    def validate_safe_terminal_state(self) -> "ToolInvocation":
        self._validate_status_payload_exclusivity()
        self._validate_tool_contract_types()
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

    @field_validator("prompt_version")
    @classmethod
    def validate_prompt_version(cls, value: str) -> str:
        if not is_supported_prompt_version(value):
            raise ValueError("unsupported promptVersion")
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
