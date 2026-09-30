"""Mindmap tool - generates Markmap-compatible markdown."""

import json
from typing import Any

from app.client import get_openai_client
from app.config import settings
from app.tools.base import BaseTool, ToolContext


class MindmapTool(BaseTool):
    """Generate a mindmap structure in Markmap format."""

    @property
    def name(self) -> str:
        return "generate_mindmap"

    @property
    def description(self) -> str:
        return (
            "根据当前笔记内容生成思维导图（Markmap格式）。"
            "返回Markdown格式的层级结构，可直接用Markmap.js渲染。"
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
        """Generate mindmap markdown using LLM."""
        note_content = kwargs.get("note_content", "")

        if not note_content or not note_content.strip():
            return json.dumps({
                "error": "笔记内容为空，无法生成思维导图"
            }, ensure_ascii=False)

        client = get_openai_client()

        try:
            response = await client.chat.completions.create(
                model=settings.ai_model,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "你是一个专业的思维导图生成助手。根据笔记内容生成Markmap格式的思维导图。\n"
                            "要求：\n"
                            "1. 使用Markdown标题语法（#, ##, ###）表示层级\n"
                            "2. 提炼核心主题和子主题\n"
                            "3. 层级清晰，逻辑合理\n"
                            "4. 不要超过4层深度\n"
                            "5. 只返回Markdown格式的内容，不要额外说明\n"
                            "示例输出：\n"
                            "# 核心主题\n"
                            "## 子主题1\n"
                            "### 要点1\n"
                            "### 要点2\n"
                            "## 子主题2\n"
                            "### 要点3"
                        )
                    },
                    {
                        "role": "user",
                        "content": f"请为以下笔记生成思维导图：\n\n{note_content}"
                    }
                ],
                temperature=0.4,
                max_tokens=800,
                timeout=10.0,
            )

            markdown = response.choices[0].message.content or "# 无法生成思维导图"

            return json.dumps({
                "markdown": markdown.strip()
            }, ensure_ascii=False)

        except Exception as e:
            return json.dumps({
                "error": f"思维导图生成失败: {str(e)}"
            }, ensure_ascii=False)
