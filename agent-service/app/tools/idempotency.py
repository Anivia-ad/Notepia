"""In-memory bounded TTL idempotency guard for tool invocations."""

import threading
import time
from collections import OrderedDict
from collections.abc import Awaitable, Callable
from typing import TypeVar

from app.tools.base import ToolRejectedError

T = TypeVar("T")


class DuplicateInvocationError(ToolRejectedError):
    """Raised when the same (request_id, invocation_id) is invoked more than once."""


class ToolIdempotencyGuard:
    """Tracks claimed (request_id, invocation_id) keys with bounded size and TTL."""

    def __init__(
        self,
        *,
        max_entries: int = 10_000,
        ttl_seconds: float = 3600.0,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if max_entries <= 0:
            raise ValueError("max_entries must be positive")
        if ttl_seconds <= 0:
            raise ValueError("ttl_seconds must be positive")
        self._max_entries = max_entries
        self._ttl_seconds = ttl_seconds
        self._clock = clock
        self._seen: OrderedDict[tuple[str, str], float] = OrderedDict()
        self._lock = threading.Lock()

    def _evict_expired(self, now: float) -> None:
        while self._seen:
            _, recorded_at = next(iter(self._seen.items()))
            if now - recorded_at >= self._ttl_seconds:
                self._seen.popitem(last=False)
            else:
                break

    def claim(self, request_id: str, invocation_id: str) -> bool:
        """Atomically claim (request_id, invocation_id). Returns False if already claimed."""
        key = (request_id, invocation_id)
        now = self._clock()
        with self._lock:
            self._evict_expired(now)
            if key in self._seen:
                return False
            while len(self._seen) >= self._max_entries:
                self._seen.popitem(last=False)
            self._seen[key] = now
            return True

    async def run_once(
        self,
        request_id: str,
        invocation_id: str,
        action: Callable[[], Awaitable[T]],
    ) -> T:
        """Claim key before executing action; raise DuplicateInvocationError on duplicate."""
        if not self.claim(request_id, invocation_id):
            raise DuplicateInvocationError("Duplicate tool invocation rejected")
        return await action()


_guard_lock = threading.Lock()
_default_guard = ToolIdempotencyGuard()


def get_idempotency_guard() -> ToolIdempotencyGuard:
    """Return the process-wide shared idempotency guard."""
    with _guard_lock:
        return _default_guard


def reset_idempotency_guard() -> ToolIdempotencyGuard:
    """Reset the shared idempotency guard (intended for test isolation)."""
    global _default_guard
    with _guard_lock:
        _default_guard = ToolIdempotencyGuard()
        return _default_guard
