"""OpenAI client singleton for connection pooling."""

from openai import AsyncOpenAI

# Singleton AsyncOpenAI client for connection pooling
_openai_client: AsyncOpenAI | None = None


def init_openai_client(base_url: str, api_key: str) -> None:
    """Initialize the singleton OpenAI client."""
    global _openai_client
    _openai_client = AsyncOpenAI(
        base_url=base_url,
        api_key=api_key,
        max_retries=2,  # Retry transient network errors
    )


async def close_openai_client() -> None:
    """Close the OpenAI client."""
    global _openai_client
    if _openai_client is not None:
        await _openai_client.close()
        _openai_client = None


def get_openai_client() -> AsyncOpenAI:
    """Get the singleton OpenAI client instance."""
    if _openai_client is None:
        raise RuntimeError("OpenAI client not initialized")
    return _openai_client
