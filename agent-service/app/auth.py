import hmac

from app.config import settings
from fastapi import Header, HTTPException, status


async def verify_agent_token(
    authorization: str | None = Header(default=None),
) -> None:
    if not authorization:
        # 判断是否缺少请求头
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="missing agent service token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    scheme, separator, token = authorization.partition(" ")
    if (
        scheme.lower() != "bearer"
        or not separator
        or not hmac.compare_digest(token, settings.agent_service_token)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="invalid agent service token",
            headers={"WWW-Authenticate": "Bearer"},
        )
