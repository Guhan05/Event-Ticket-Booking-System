"""Models package."""
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy import String, event
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.types import TypeDecorator, CHAR
import uuid
import datetime


class GUID(TypeDecorator):
    """Platform-independent GUID type.
    Uses PostgreSQL's UUID type, otherwise uses CHAR(36) for SQLite.
    """
    impl = CHAR
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == 'postgresql':
            return dialect.type_descriptor(PG_UUID())
        else:
            return dialect.type_descriptor(CHAR(36))

    def process_bind_param(self, value, dialect):
        if value is None:
            return value
        if dialect.name == 'postgresql':
            return str(value)
        else:
            if not isinstance(value, uuid.UUID):
                return str(uuid.UUID(value))
            return str(value)

    def process_result_value(self, value, dialect):
        if value is None:
            return value
        if not isinstance(value, uuid.UUID):
            return uuid.UUID(value)
        return value


class Base(DeclarativeBase):
    pass


def utc_now():
    return datetime.datetime.now(datetime.timezone.utc)


# Register event listeners to set timestamps
def _set_created_at(mapper, connection, target):
    if target.created_at is None:
        target.created_at = utc_now()
    if target.updated_at is None:
        target.updated_at = utc_now()


def _set_updated_at(mapper, connection, target):
    target.updated_at = utc_now()


from app.models.user import User
from app.models.event import Event
from app.models.booking import Booking
from app.models.booking_history import BookingHistory
from app.models.refresh_token import RefreshToken

__all__ = [
    "Base",
    "GUID",
    "User",
    "Event",
    "Booking",
    "BookingHistory",
    "RefreshToken",
    "utc_now",
]