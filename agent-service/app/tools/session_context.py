"""Business tool that delegates all resource access to Java."""

from pydantic import BaseModel

from app.capability import BUSINESS_TOOL_NAME
from app.config import settings
from app.java_client import JavaToolClient
from app.model import (
    AgentToolRequest,
    ReadSessionContextArguments,
    SessionContextResult,
)
from app.tools.base import BaseTool, ToolContext, ToolRejectedError, ToolTimeoutError


class ReadSessionContextTool(BaseTool):
    name = BUSINESS_TOOL_NAME
    description = "Read up to ten successful messages from the current authorized AI session."
    arguments_model = ReadSessionContextArguments
    result_model = SessionContextResult

    async def _execute(self, ctx: ToolContext, arguments: BaseModel) -> SessionContextResult:
        capability = ctx.tool_capabilities.get(self.name)
        if not capability or not ctx.invocation_id:
            raise ToolRejectedError("Tool invocation rejected")
        request = AgentToolRequest(
            toolProtocolVersion="v1", requestId=ctx.request_id,
            invocationId=ctx.invocation_id, toolName=self.name, capability=capability,
            context={
                "user": {"userId": ctx.user_id, "role": ctx.user_role},
                "note": {"noteId": ctx.note_id},
                "session": {"sessionId": ctx.session_id},
            },
            arguments=arguments,
        )
        try:
            return await JavaToolClient(settings).execute(request)
        except TimeoutError as exc:
            raise ToolTimeoutError("Tool execution timed out") from exc
