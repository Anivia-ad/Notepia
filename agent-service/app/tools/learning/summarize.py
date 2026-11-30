"""Structured summary tool backed by the current note context."""

from typing import Any

from pydantic import BaseModel

from app.client import get_openai_client
from app.model import SummaryResult
from app.tools.learning.common import LearningJsonTool


class SummarizeTool(LearningJsonTool):
    """Generate a non-empty summary without accepting note content as an argument."""

    temperature = 0.3

    @property
    def name(self) -> str:
        return "summarize"

    @property
    def description(self) -> str:
        return "根据服务端提供的当前笔记正文生成结构化总结。"

    @property
    def result_model(self) -> type[BaseModel]:
        return SummaryResult

    def _get_client(self) -> Any:
        return get_openai_client()
