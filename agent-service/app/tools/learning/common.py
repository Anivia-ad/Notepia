"""Shared execution helpers for structured JSON learning tools."""

from abc import ABC, abstractmethod
from collections.abc import Callable
from typing import Any, ClassVar

from pydantic import BaseModel

from app.config import settings
from app.model import EmptyToolArguments
from app.prompts.registry import get_prompt_bundle
from app.tools.base import (
    BaseTool,
    ToolContext,
    extract_response_content,
    parse_json_object,
)


async def execute_json_learning_tool[TResult: BaseModel](
    *,
    tool_name: str,
    ctx: ToolContext,
    result_model: type[TResult],
    temperature: float,
    client_factory: Callable[[], Any],
) -> TResult:
    """Invoke the configured LLM client in JSON-object mode and validate the structured result."""
    prompt = get_prompt_bundle(ctx.prompt_version).tools[tool_name]
    response = await client_factory().chat.completions.create(
        model=settings.ai_model,
        messages=[
            {"role": "system", "content": prompt.system},
            {
                "role": "user",
                "content": prompt.user_template.format(
                    course_name=ctx.course_name,
                    note_title=ctx.note_title,
                    note_content=ctx.note_content,
                ),
            },
        ],
        temperature=temperature,
        stream=False,
        timeout=settings.tool_timeout_seconds,
        response_format={"type": "json_object"},
    )
    payload = parse_json_object(extract_response_content(response))
    return result_model.model_validate(payload)


class LearningJsonTool(BaseTool, ABC):
    """Base class for empty-argument learning tools backed by JSON-mode LLM completions."""

    temperature: ClassVar[float]

    @property
    def arguments_model(self) -> type[BaseModel]:
        return EmptyToolArguments

    @abstractmethod
    def _get_client(self) -> Any:
        """Return the OpenAI client from the concrete tool module for monkeypatch compatibility."""

    async def _execute(self, ctx: ToolContext, _arguments: BaseModel) -> BaseModel:
        return await execute_json_learning_tool(
            tool_name=self.name,
            ctx=ctx,
            result_model=self.result_model,
            temperature=self.temperature,
            client_factory=self._get_client,
        )
