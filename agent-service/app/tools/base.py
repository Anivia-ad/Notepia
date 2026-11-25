"""Shared contracts and helpers for the learning tools."""

import json
import logging
from abc import ABC, abstractmethod
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any

from openai import APITimeoutError
from pydantic import BaseModel, ValidationError

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class ToolContext:
    """Server-owned context; model arguments cannot replace note content."""

    request_id: str
    user_id: int
    note_id: int
    session_id: int
    note_title: str
    course_name: str
    note_content: str
    user_role: int = 0
    tool_capabilities: Mapping[str, str] = field(default_factory=dict)
    invocation_id: str | None = None
    prompt_version: str = "v2-grounding"


class ToolError(Exception):
    """Safe, non-sensitive tool failure."""


class ToolArgumentError(ToolError):
    """The model returned arguments that do not match the tool schema."""


class ToolRejectedError(ToolError):
    """A business boundary safely refused a tool invocation."""


class ToolResultError(ToolError):
    """The tool provider returned a result that does not match its schema."""


class ToolTimeoutError(ToolError):
    """The tool provider exceeded its request timeout."""


class ToolExecutionError(ToolError):
    """The tool failed without exposing its underlying exception."""


class BaseTool(ABC):
    """Base class that validates both input arguments and structured results."""

    @property
    @abstractmethod
    def name(self) -> str:
        """Stable protocol name."""

    @property
    @abstractmethod
    def description(self) -> str:
        """Description sent to the model."""

    @property
    @abstractmethod
    def arguments_model(self) -> type[BaseModel]:
        """Pydantic model for model-supplied arguments."""

    @property
    @abstractmethod
    def result_model(self) -> type[BaseModel]:
        """Pydantic model for the structured tool result."""

    def validate_arguments(self, arguments: Any) -> BaseModel:
        if not isinstance(arguments, (Mapping, BaseModel)):
            raise ToolArgumentError("tool arguments must be an object")
        try:
            return self.arguments_model.model_validate(arguments)
        except ValidationError as exc:
            raise ToolArgumentError("tool arguments are invalid") from exc

    async def execute(
        self,
        ctx: ToolContext,
        arguments: Mapping[str, Any] | BaseModel,
    ) -> BaseModel:
        validated_arguments = self.validate_arguments(arguments)
        try:
            if not ctx.note_content.strip():
                raise ToolResultError("tool context is empty")
            raw_result = await self._execute(ctx, validated_arguments)
            return self.result_model.model_validate(raw_result)
        except ToolError:
            raise
        except APITimeoutError as exc:
            logger.warning(
                "tool provider timed out requestId=%s toolName=%s",
                ctx.request_id,
                self.name,
            )
            raise ToolTimeoutError("tool provider timed out") from exc
        except ValidationError as exc:
            logger.warning(
                "tool result invalid requestId=%s toolName=%s errorType=%s",
                ctx.request_id,
                self.name,
                type(exc).__name__,
            )
            raise ToolResultError("tool result validation failed") from exc
        except Exception as exc:
            logger.warning(
                "tool execution failed requestId=%s toolName=%s errorType=%s",
                ctx.request_id,
                self.name,
                type(exc).__name__,
            )
            raise ToolExecutionError("tool execution failed") from exc



    @abstractmethod
    async def _execute(self, ctx: ToolContext, arguments: BaseModel) -> Any:
        """Execute using only server-owned context and validated arguments."""

    def to_openai_function(self) -> dict[str, Any]:
        """Convert the typed tool contract to an OpenAI function definition."""

        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.arguments_model.model_json_schema(by_alias=True),
            },
        }


def extract_response_content(response: Any) -> str:
    choices = getattr(response, "choices", None)
    if not choices:
        raise ToolResultError("tool provider returned no result")
    if getattr(choices[0], "finish_reason", None) != "stop":
        raise ToolResultError("tool provider response is incomplete")
    message = getattr(choices[0], "message", None)
    content = getattr(message, "content", None) if message is not None else None
    if not isinstance(content, str) or not content.strip():
        raise ToolResultError("tool provider returned an empty result")
    return content.strip()


def parse_json_object(content: str) -> dict[str, Any]:
    candidate = content.strip()
    if candidate.startswith("```"):
        lines = candidate.splitlines()
        if lines and lines[0].strip().lower() in {"```", "```json"}:
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        candidate = "\n".join(lines).strip()
    try:
        payload = json.loads(candidate)
    except (TypeError, json.JSONDecodeError) as exc:
        raise ToolResultError("tool provider returned invalid JSON") from exc
    if not isinstance(payload, dict):
        raise ToolResultError("tool provider returned a non-object result")
    return payload
