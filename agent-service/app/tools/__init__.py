"""Agent tools package."""

from app.tools.learning import MindmapTool, QuizTool, SummarizeTool
from app.tools.registry import get_registry

# Register all available tools
_registry = get_registry()
_registry.register(SummarizeTool())
_registry.register(QuizTool())
_registry.register(MindmapTool())

__all__ = ["get_registry"]
