"""Booking schemas."""
from __future__ import annotations

from pydantic import BaseModel, Field, field_validator, StrictInt, ConfigDict
from typing import Optional, TypeVar

from datetime import datetime
from decimal import Decimal
import uuid

from app.models.booking import BookingStatus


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

    @classmethod
    def from_booking(cls, booking) -> "BookingOut":
        return cls(
            id=booking.id,
            event_id=booking.event_id,
            user_id=booking.user_id,
            tickets=booking.tickets,
            ticket_price_at_booking=booking.ticket_price_at_booking,
            total_price=booking.total_price,
            booking_time=booking.booking_time,
            status=booking.status.value,
            cancelled_at=booking.cancelled_at,
            created_at=booking.created_at,
            updated_at=booking.updated_at,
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