"""Event schemas."""
from pydantic import BaseModel, Field, field_validator, ConfigDict
from typing import Optional
from datetime import datetime, timezone
from decimal import Decimal
import uuid
import re
from app.models.event import EventCategory
from app.core.exceptions import EventDateTimePastError


class EventCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    
    event_code: str = Field(..., min_length=3, max_length=50, pattern=r"^[A-Z0-9_-]+$")
    name: str = Field(..., min_length=1, max_length=255)
    venue: str = Field(..., min_length=1, max_length=255)
    category: EventCategory
    starts_at: datetime = Field(...)
    ticket_price: Decimal = Field(..., ge=0)
    total_seats: int = Field(..., ge=1)
    
    @field_validator('event_code')
    @classmethod
    def validate_event_code(cls, v: str) -> str:
        return v.strip().upper()
    
    @field_validator('starts_at')
    @classmethod
    def validate_starts_at_future(cls, v: datetime) -> datetime:
        if v <= datetime.now(timezone.utc):
            raise EventDateTimePastError()
        return v


class EventUpdate(BaseModel):
    event_code: Optional[str] = Field(None, min_length=3, max_length=50, pattern=r"^[A-Z0-9_-]+$")
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    venue: Optional[str] = Field(None, min_length=1, max_length=255)
    category: Optional[EventCategory] = None
    starts_at: Optional[datetime] = None
    ticket_price: Optional[Decimal] = Field(None, ge=0)
    total_seats: Optional[int] = Field(None, ge=1)
    
    @field_validator('event_code')
    @classmethod
    def validate_event_code(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            return v.strip().upper()
        return v
    
    @field_validator('starts_at')
    @classmethod
    def validate_starts_at_future(cls, v: Optional[datetime]) -> Optional[datetime]:
        if v is not None and v <= datetime.now(timezone.utc):
            raise EventDateTimePastError()
        return v


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    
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
    def from_event(cls, event) -> "EventOut":
        now = datetime.now(timezone.utc)
        starts_at = event.starts_at
        if starts_at.tzinfo is None:
            starts_at = starts_at.replace(tzinfo=timezone.utc)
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
            has_started=starts_at <= now,
        )


class PaginatedEvents(BaseModel):
    items: list[EventOut]
    total: int
    limit: int
    offset: int