import json
import logging

from openai import APIError
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app.auth import verify_agent_token
from app.config import settings
from app.client import get_openai_client
from app.model import AgentRunRequest

router = APIRouter(prefix="/internal/v1/agent", tags=["Agent Service"])
logger = logging.getLogger(__name__)


@router.post(
    "/runs/stream",
    dependencies=[Depends(verify_agent_token)],
)
async def stream_agent_run(
    request: AgentRunRequest,
) -> StreamingResponse:
    """
    执行真实 LLM 推理的流式端点。
    使用 OpenAI SDK 连接讯飞星火 API，复用 Java 后端配置。
    """

    async def events():
        try:
            logger.info("agent requestId=%s sessionId=%s started user=%s",
                        request.request_id, request.session_id, request.user.user_id)

            # 使用单例客户端（带重试和连接池）
            client = get_openai_client()

            # 使用 XML 标签包裹笔记内容，防止提示注入
            note_content_safe = f"<note>\n{request.note.content}\n</note>"

            # 构建 messages：系统提示 + 历史对话 + 当前问题
            messages = [
                {
                    "role": "system",
                    "content": (
                        "你是一个基于课程笔记的AI助手。根据用户提供的笔记内容回答问题。"
                        "如果问题与笔记内容相关,请基于笔记内容回答；"
                        "如果问题超出笔记范围,可以提供一般性帮助。"
                        f"\n\n当前笔记内容：\n{note_content_safe}"
                    ),
                }
            ]

            # 添加历史对话
            for msg in request.conversation_history:
                messages.append({"role": msg.role, "content": msg.content})

            # 添加当前问题
            messages.append({"role": "user", "content": request.current_question})

            # 调用 LLM 流式 API，设置 30 秒超时
            stream = await client.chat.completions.create(
                model=settings.ai_model,
                messages=messages,
                temperature=settings.ai_temperature,
                stream=True,
                timeout=30.0,
            )

            # 迭代 chunk 并按 SSE 格式 yield
            async for chunk in stream:
                # 检查 choices 非空且有内容
                if (
                    chunk.choices
                    and len(chunk.choices) > 0
                    and chunk.choices[0].delta.content
                ):
                    content = chunk.choices[0].delta.content
                    # 转义为 JSON 字符串（Java 侧期望 data 是 JSON 字符串）
                    data_json = json.dumps(content, ensure_ascii=False)
                    yield f"event: chunk\ndata: {data_json}\n\n"

            # 发送 done 事件（成功路径）
            yield "event: done\ndata: {}\n\n"

        except APIError as e:
            logger.error(
                "agent requestId=%s sessionId=%s API error: %s",
                request.request_id, request.session_id, e, exc_info=True
            )
            error_message = f"LLM provider error: {e.message}"
            yield f'event: error\ndata: {json.dumps(error_message, ensure_ascii=False)}\n\n'
            yield "event: done\ndata: {}\n\n"

        except TimeoutError:
            logger.error(
                "agent requestId=%s sessionId=%s timeout after 30s",
                request.request_id, request.session_id
            )
            error_message = "Request timeout"
            yield f'event: error\ndata: {json.dumps(error_message, ensure_ascii=False)}\n\n'
            yield "event: done\ndata: {}\n\n"

        except Exception as e:
            logger.error(
                "agent requestId=%s sessionId=%s unexpected error: %s",
                request.request_id, request.session_id, e, exc_info=True
            )
            error_message = "Internal server error"
            yield f'event: error\ndata: {json.dumps(error_message, ensure_ascii=False)}\n\n'
            yield "event: done\ndata: {}\n\n"

        finally:
            logger.info("agent requestId=%s sessionId=%s stream closed",
                        request.request_id, request.session_id)
    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )
