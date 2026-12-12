"""Booking schemas."""
from __future__ import annotations

from pydantic import BaseModel, Field, field_validator, StrictInt, ConfigDict
from typing import Optional, TypeVar

from datetime import datetime
from decimal import Decimal
import uuid

from app.models.booking import BookingStatus
from app.models.event import EventCategory
from app.core.datetime import ensure_utc, utc_now


class EventSummary(BaseModel):
    """Minimal event information attached to a booking."""

    id: uuid.UUID
    event_code: str
    name: str
    venue: str
    category: EventCategory
    starts_at: datetime
    ticket_price: Decimal
    total_seats: int
    seats_available: int
    is_sold_out: bool
    has_started: bool

    @classmethod
    def from_event(cls, event, now: datetime | None = None) -> "EventSummary":
        now = ensure_utc(now) if now else utc_now()
        return cls(
            id=event.id,
            event_code=event.event_code,
            name=event.name,
            venue=event.venue,
            category=event.category,
            starts_at=event.starts_at,
            ticket_price=event.ticket_price,
            total_seats=event.total_seats,
            seats_available=event.seats_available,
            is_sold_out=event.seats_available == 0,
            has_started=ensure_utc(event.starts_at) <= now,
        )


class BookingCreate(BaseModel):
    """Schema for creating a booking."""
    model_config = ConfigDict(str_strip_whitespace=True)

    tickets: StrictInt = Field(..., ge=1, le=10000)

    @field_validator('tickets', mode='after')
    @classmethod
    def validate_tickets_value(cls, v: int) -> int:
        if v < 1:
            raise ValueError("tickets must be >= 1")
        if v > 10000:
            raise ValueError("tickets must be <= 10000")
        return v


class BookingOut(BaseModel):
    """Schema for booking response."""
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    event_id: uuid.UUID
    user_id: uuid.UUID
    tickets: int
    ticket_price_at_booking: Decimal
    total_price: Decimal
    booking_time: datetime
    status: str
    cancelled_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime
    event: Optional[EventSummary] = None
    can_cancel: bool = False

    @classmethod
    def from_booking(
        cls,
        booking,
        event=None,
        now: datetime | None = None,
    ) -> "BookingOut":
        now = ensure_utc(now) if now else utc_now()
        status = booking.status.value if hasattr(booking.status, "value") else str(booking.status)
        if event is None:
            event = getattr(booking, "event", None)
        can_cancel = (
            status == BookingStatus.CONFIRMED.value
            and event is not None
            and ensure_utc(event.starts_at) > now
        )
        return cls(
            id=booking.id,
            event_id=booking.event_id,
            user_id=booking.user_id,
            tickets=booking.tickets,
            ticket_price_at_booking=booking.ticket_price_at_booking,
            total_price=booking.total_price,
            booking_time=booking.booking_time,
            status=status,
            cancelled_at=booking.cancelled_at,
            created_at=booking.created_at,
            updated_at=booking.updated_at,
            event=EventSummary.from_event(event, now=now) if event is not None else None,
            can_cancel=can_cancel,
        )


class PaginatedBooking(BaseModel):
    items: list[BookingOut]
    total: int
    limit: int
    offset: int


class AddSeats(BaseModel):
    """Schema for adding seats to an event."""
    model_config = ConfigDict(str_strip_whitespace=True)

    seats: StrictInt = Field(..., ge=1)

    @field_validator('seats', mode='after')
    @classmethod
    def validate_seats_value(cls, v: int) -> int:
        if v < 1:
            raise ValueError("seats must be >= 1")
        return v