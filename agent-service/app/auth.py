import hmac

from fastapi import Header, HTTPException, status

from app.config import settings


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
        not settings.agent_service_token.strip()
        or not token.strip()
        or scheme.lower() != "bearer"
        or not separator
        or not hmac.compare_digest(token, settings.agent_service_token)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="invalid agent service token",
            headers={"WWW-Authenticate": "Bearer"},
        )
