from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.config import settings
from app.client import init_openai_client, close_openai_client
from app.routers.agent import router as agent_router
from app.routers.health import router as health_router



@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan: initialize and cleanup resources."""
    # Startup: create OpenAI client with retry configuration
    init_openai_client(
        base_url=settings.ai_base_url,
        api_key=settings.ai_api_key,
    )
    yield
    # Shutdown: close client
    await close_openai_client()


app = FastAPI(
    title="Campus Notes Agent Service",
    version="v1",
    lifespan=lifespan,
)

app.include_router(agent_router)
app.include_router(health_router)

