"""UTC timezone utilities."""
from datetime import datetime, timezone


def utc_now() -> datetime:
    """Return current UTC time with timezone info."""
    return datetime.now(timezone.utc)