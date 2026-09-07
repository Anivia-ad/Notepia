from fastapi import FastAPI

from app.routers.agent import router as agent_router
from app.routers.health import router as health_router

app = FastAPI(title="Campus Notes Agent Service", version="v1")

app.include_router(agent_router)
app.include_router(health_router)
