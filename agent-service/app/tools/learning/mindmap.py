"""Markmap Markdown tool backed by the current note context."""

from typing import Any

from pydantic import BaseModel

from app.client import get_openai_client
from app.model import MindmapResult
from app.tools.learning.common import LearningJsonTool


class MindmapTool(LearningJsonTool):
    """Generate non-empty Markmap-compatible Markdown."""

    temperature = 0.4

    @property
    def name(self) -> str:
        return "mindmap"

    @property
    def description(self) -> str:
        return "根据服务端提供的当前笔记正文生成非空的 Markmap Markdown。"

    @property
    def result_model(self) -> type[BaseModel]:
        return MindmapResult

    def _get_client(self) -> Any:
        return get_openai_client()
