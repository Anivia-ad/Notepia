"""Tool registry for managing available agent tools."""

from typing import Dict, List

from app.tools.base import BaseTool


class ToolRegistry:
    """Registry for managing and filtering agent tools."""

    def __init__(self):
        self._tools: Dict[str, BaseTool] = {}

    def register(self, tool: BaseTool) -> None:
        """Register a tool instance."""
        self._tools[tool.name] = tool

    def get(self, name: str) -> BaseTool | None:
        """Get a tool by name."""
        return self._tools.get(name)

    def filter_by_whitelist(self, allowed: List[str]) -> List[BaseTool]:
        """
        Filter tools by whitelist.

        Args:
            allowed: List of allowed tool names

        Returns:
            List of tool instances matching the whitelist
        """
        return [
            tool for name, tool in self._tools.items()
            if name in allowed
        ]

    def get_openai_functions(self, allowed: List[str]) -> List[dict]:
        """
        Get OpenAI function definitions for whitelisted tools.

        Args:
            allowed: List of allowed tool names

        Returns:
            List of OpenAI function definitions
        """
        tools = self.filter_by_whitelist(allowed)
        return [tool.to_openai_function() for tool in tools]

    def all_names(self) -> List[str]:
        """Get all registered tool names."""
        return list(self._tools.keys())


# Global registry singleton
_registry = ToolRegistry()


def get_registry() -> ToolRegistry:
    """Get the global tool registry."""
    return _registry
