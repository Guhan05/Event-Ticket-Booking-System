"""UTC timezone utilities."""
from datetime import datetime, timezone


def utc_now() -> datetime:
    """Return current UTC time with timezone info."""
    return datetime.now(timezone.utc)


def ensure_utc(value: datetime) -> datetime:
    """Return ``value`` as an aware UTC datetime.

    Values coming from HTTP clients (HTML ``datetime-local`` inputs for example)
    are frequently naive. Treating a naive value as UTC keeps comparisons with
    timezone-aware timestamps safe instead of raising ``TypeError``.
    """
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)