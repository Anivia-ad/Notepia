"""Registry and request-scoped whitelist resolution for agent tools."""

from collections.abc import Sequence

from app.tools.base import BaseTool
from app.tools.learning.mindmap import MindmapTool
from app.tools.learning.quiz import QuizTool
from app.tools.learning.summarize import SummarizeTool
from app.tools.session_context import ReadSessionContextTool


class ToolRegistryError(ValueError):
    """A request cannot resolve its requested tool whitelist."""


class UnknownToolError(ToolRegistryError):
    """The request contains a tool that is not registered."""


class ToolRegistry:
    """Registry for the small, explicit set of executable tools."""

    def __init__(self) -> None:
        self._tools: dict[str, BaseTool] = {}

    def register(self, tool: BaseTool) -> None:
        if tool.name in self._tools:
            raise ValueError(f"tool already registered: {tool.name}")
        self._tools[tool.name] = tool

    def get(self, name: str) -> BaseTool | None:
        return self._tools.get(name)

    def normalize_allowed(self, allowed: Sequence[str]) -> list[str]:
        normalized: list[str] = []
        for name in allowed:
            if not isinstance(name, str) or not name.strip():
                raise ToolRegistryError("allowed tools must be non-empty strings")
            if name not in self._tools:
                raise UnknownToolError("allowed tools contains an unknown tool")
            if name not in normalized:
                normalized.append(name)
        return normalized

    def filter_by_whitelist(self, allowed: Sequence[str]) -> list[BaseTool]:
        return [self._tools[name] for name in self.normalize_allowed(allowed)]

    def get_openai_functions(self, allowed: Sequence[str]) -> list[dict]:
        return [tool.to_openai_function() for tool in self.filter_by_whitelist(allowed)]

    def all_names(self) -> list[str]:
        return list(self._tools)


_registry = ToolRegistry()
_registry.register(SummarizeTool())
_registry.register(QuizTool())
_registry.register(MindmapTool())
_registry.register(ReadSessionContextTool())


def get_registry() -> ToolRegistry:
    return _registry
