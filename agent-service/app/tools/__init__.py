"""Agent tools package."""

def get_registry():
    from app.tools.registry import get_registry as resolve_registry

    return resolve_registry()

__all__ = ["get_registry"]
