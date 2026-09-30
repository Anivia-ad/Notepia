"""Summarize tool - generates structured note summary."""

import json
from typing import Any

from app.client import get_openai_client
from app.config import settings
from app.tools.base import BaseTool, ToolContext


class SummarizeTool(BaseTool):
    """Generate a structured summary of the current note."""

    @property
    def name(self) -> str:
        return "summarize_note"

    @property
    def description(self) -> str:
        return (
            "生成当前笔记的结构化总结。总结包含核心概念、要点和关键信息。"
            "返回不超过200字的中文总结。"
        )

    @property
    def parameters(self) -> dict[str, Any]:
        return {
            "type": "object",
            "properties": {
                "note_content": {
                    "type": "string",
                    "description": "笔记内容（从上下文获取）"
                }
            },
            "required": ["note_content"]
        }

    async def execute(self, ctx: ToolContext, **kwargs) -> str:
        """Generate note summary using LLM."""
        note_content = kwargs.get("note_content", "")

        if not note_content or not note_content.strip():
            return json.dumps({
                "error": "笔记内容为空，无法生成总结"
            }, ensure_ascii=False)

        client = get_openai_client()

        try:
            # Call LLM to generate summary
            response = await client.chat.completions.create(
                model=settings.ai_model,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "你是一个专业的笔记总结助手。请根据用户提供的笔记内容，"
                            "生成一个结构清晰、重点突出的总结。总结应该：\n"
                            "1. 提炼核心概念和关键信息\n"
                            "2. 按逻辑组织要点\n"
                            "3. 控制在200字以内\n"
                            "4. 使用清晰的中文表达"
                        )
                    },
                    {
                        "role": "user",
                        "content": f"请总结以下笔记：\n\n{note_content}"
                    }
                ],
                temperature=0.3,
                max_tokens=500,
                timeout=10.0,
            )

            summary = response.choices[0].message.content or "无法生成总结"

            return json.dumps({
                "summary": summary.strip()
            }, ensure_ascii=False)

        except Exception as e:
            return json.dumps({
                "error": f"总结生成失败: {str(e)}"
            }, ensure_ascii=False)
