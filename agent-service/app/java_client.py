"""Single-attempt HTTP adapter for Java's authoritative business tool boundary."""

import httpx
from pydantic import ValidationError

from app.capability import strict_json_loads
from app.config import Settings
from app.model import AgentToolRequest, AgentToolResponse, SessionContextResult
from app.tools.base import ToolRejectedError, ToolResultError

MAX_CALLBACK_ENVELOPE_BYTES = 8_000


class JavaToolRejectedError(ToolRejectedError):
    """Java rejected authentication, authorization or callback input."""


class JavaToolClient:
    def __init__(self, settings: Settings, client: httpx.AsyncClient | None = None) -> None:
        self.settings = settings
        self.client = client

    async def execute(self, request: AgentToolRequest) -> SessionContextResult:
        if not self.settings.agent_service_token.strip():
            raise JavaToolRejectedError("Tool invocation rejected")
        try:
            if self.client is not None:
                response = await self._post(self.client, request)
            else:
                async with httpx.AsyncClient(follow_redirects=False, trust_env=False) as client:
                    response = await self._post(client, request)
        except httpx.TimeoutException as exc:
            raise TimeoutError("Tool execution timed out") from exc
        except httpx.HTTPError as exc:
            raise ToolResultError("Tool result unavailable") from exc

        if response.status_code in {401, 403, 422}:
            raise JavaToolRejectedError("Tool invocation rejected")
        if response.status_code != 200 or len(response.content) > MAX_CALLBACK_ENVELOPE_BYTES:
            raise ToolResultError("Tool result unavailable")
        try:
            payload = strict_json_loads(response.content.decode("utf-8"))
            result = AgentToolResponse.model_validate(payload)
            for field in ("tool_protocol_version", "request_id", "invocation_id", "tool_name"):
                if getattr(result, field) != getattr(request, field):
                    raise ValueError("callback response echo mismatch")
            return result.result
        except (UnicodeError, ValueError, TypeError, ValidationError) as exc:
            raise ToolResultError("Tool result unavailable") from exc

    async def _post(self, client: httpx.AsyncClient, request: AgentToolRequest) -> httpx.Response:
        return await client.post(
            self.settings.java_backend_url.rstrip("/") + "/internal/v1/agent/tools/execute",
            headers={"Authorization": "Bearer " + self.settings.agent_service_token},
            json=request.model_dump(mode="json", by_alias=True),
            timeout=self.settings.java_tool_callback_timeout_seconds,
        )
