"""Base classes for agent tools."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any


@dataclass
class ToolContext:
    """Context passed to tool execution."""
    request_id: str
    user_id: int
    note_id: int
    session_id: int


class BaseTool(ABC):
    """Base class for all agent tools."""

    @property
    @abstractmethod
    def name(self) -> str:
        """Tool identifier (must match OpenAI function name)."""
        pass

    @property
    @abstractmethod
    def description(self) -> str:
        """Human-readable tool description for LLM."""
        pass

    @property
    @abstractmethod
    def parameters(self) -> dict[str, Any]:
        """JSON Schema for tool parameters."""
        pass

    @abstractmethod
    async def execute(self, ctx: ToolContext, **kwargs) -> str:
        """
        Execute the tool with given context and arguments.

        Args:
            ctx: Tool execution context
            **kwargs: Tool-specific arguments matching the parameters schema

        Returns:
            String result to be sent back to the LLM
        """
        pass

    def to_openai_function(self) -> dict[str, Any]:
        """Convert tool definition to OpenAI function format."""
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.parameters,
            }
        }
