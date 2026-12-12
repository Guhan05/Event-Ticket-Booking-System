"""Clock protocol for injectable time dependency."""
from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Protocol


class Clock(Protocol):
    """Protocol for UTC datetime providers."""

    @abstractmethod
    def now(self) -> datetime:
        """Return current UTC datetime."""
        ...


class SystemClock(Clock):
    """Real system clock using utc_now from app.core.datetime."""

    def now(self) -> datetime:
        from app.core.datetime import utc_now
        return utc_now()


class FixedClock(Clock):
    """Fixed datetime for deterministic testing."""

    def __init__(self, fixed: datetime) -> None:
        if fixed.tzinfo is None:
            fixed = fixed.replace(tzinfo=timezone.utc)
        self._fixed = fixed

    def now(self) -> datetime:
        return self._fixed


# Module-level instance for FastAPI dependency override
_system_clock = SystemClock()


def get_clock() -> Clock:
    """Dependency that provides the current clock instance."""
    return _system_clock