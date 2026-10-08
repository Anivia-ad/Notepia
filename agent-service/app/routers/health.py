from app.config import settings
from app.model import HealthResponse
from fastapi import APIRouter

router = APIRouter(prefix="/internal", tags=["internal"])


@router.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        app_name=settings.app_name,
        protocol_version=settings.protocol_version,
    )
