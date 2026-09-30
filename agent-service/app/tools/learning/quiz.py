"""Quiz tool - generates multiple choice questions."""

import json
from typing import Any

from app.client import get_openai_client
from app.config import settings
from app.tools.base import BaseTool, ToolContext


class QuizTool(BaseTool):
    """Generate quiz questions based on note content."""

    @property
    def name(self) -> str:
        return "generate_quiz"

    @property
    def description(self) -> str:
        return (
            "根据当前笔记内容生成3道选择题，用于测试学习效果。"
            "每道题包含问题、4个选项和正确答案。"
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
        """Generate quiz questions using LLM."""
        note_content = kwargs.get("note_content", "")

        if not note_content or not note_content.strip():
            return json.dumps({
                "error": "笔记内容为空，无法生成测验"
            }, ensure_ascii=False)

        client = get_openai_client()

        try:
            response = await client.chat.completions.create(
                model=settings.ai_model,
                messages=[
                    {
                        "role": "system",
                        "content": (
                            "你是一个专业的题目生成助手。根据笔记内容生成3道选择题。\n"
                            "要求：\n"
                            "1. 每道题测试重要知识点\n"
                            "2. 每题4个选项（A/B/C/D），只有1个正确答案\n"
                            "3. 选项设计合理，干扰项有效\n"
                            "4. 返回严格的JSON格式：\n"
                            '{"questions": [{"question": "...", "options": {"A": "...", "B": "...", "C": "...", "D": "..."}, "answer": "A"}]}'
                        )
                    },
                    {
                        "role": "user",
                        "content": f"请根据以下笔记生成3道选择题：\n\n{note_content}"
                    }
                ],
                temperature=0.5,
                max_tokens=1000,
                timeout=10.0,
            )

            content = response.choices[0].message.content or "{}"

            # Try to parse as JSON
            try:
                quiz_data = json.loads(content)
                return json.dumps(quiz_data, ensure_ascii=False)
            except json.JSONDecodeError:
                # If LLM didn't return valid JSON, wrap it
                return json.dumps({
                    "error": "生成的测验格式不正确",
                    "raw_content": content
                }, ensure_ascii=False)

        except Exception as e:
            return json.dumps({
                "error": f"测验生成失败: {str(e)}"
            }, ensure_ascii=False)
