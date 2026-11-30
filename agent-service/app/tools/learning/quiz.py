"""Structured three-question quiz tool backed by the current note context."""

from typing import Any

from pydantic import BaseModel

from app.client import get_openai_client
from app.model import QuizResult
from app.tools.learning.common import LearningJsonTool


class QuizTool(LearningJsonTool):
    """Generate exactly three A-D multiple-choice questions."""

    temperature = 0.5

    @property
    def name(self) -> str:
        return "quiz"

    @property
    def description(self) -> str:
        return "根据服务端提供的当前笔记正文生成恰好三道 A-D 选择题。"

    @property
    def result_model(self) -> type[BaseModel]:
        return QuizResult

    def _get_client(self) -> Any:
        return get_openai_client()
