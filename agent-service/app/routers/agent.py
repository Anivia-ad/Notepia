from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app.auth import verify_agent_token
from app.model import AgentRunRequest

router = APIRouter(prefix="/internal/v1/agent", tags=["Agent Service"])


@router.post(
    "/runs/stream",
    dependencies=[Depends(verify_agent_token)],
)
async def stream_agent_run(
    request: AgentRunRequest,
) -> StreamingResponse:
    async def events():
        yield "event: chunk\ndata: 模拟回答：已收到当前笔记内容。\n\n"
        yield "event: chunk\ndata: 当前服务处于模拟模式。\n\n"
        yield (f'event: done\ndata: {{"requestId":"{request.request_id}"}}\n\n')

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )
