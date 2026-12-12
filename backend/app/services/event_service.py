"""Event service."""
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError
from datetime import datetime
from decimal import Decimal
import uuid
from app.schemas.event import EventCreate, EventUpdate, EventOut, PaginatedEvents
from app.models.event import Event, EventCategory
from app.repositories.event_repo import EventRepository
from app.core.datetime import ensure_utc
from app.core.exceptions import (
    EventCodeExistsError, EventDateTimePastError, EventHasBookingsError,
    TotalSeatsBelowBookedError, NotFoundError, ConflictError, ValidationError
)
from app.core.clock import Clock


class EventService:
    def __init__(self, event_repo: EventRepository, clock: Clock):
        self.event_repo = event_repo
        self._clock = clock

    async def create_event(self, data: EventCreate, created_by: uuid.UUID) -> EventOut:
        # Check if event_code already exists
        existing = await self.event_repo.get_by_code(data.event_code)
        if existing:
            raise EventCodeExistsError()
        
        event = Event(
            event_code=data.event_code,
            name=data.name,
            venue=data.venue,
            category=data.category,
            starts_at=data.starts_at,
            ticket_price=data.ticket_price,
            total_seats=data.total_seats,
            seats_available=data.total_seats,  # Initially all seats available
            created_by=created_by,
        )
        
        try:
            event = await self.event_repo.create(event)
        except IntegrityError:
            # Catch unique constraint violation at DB level
            raise EventCodeExistsError()
        
        return EventOut.from_event(event)

    async def list_upcoming_events(
        self, limit: int = 20, offset: int = 0, sort: str = "starts_at_asc"
    ) -> PaginatedEvents:
        now = self._clock.now()
        events, total = await self.event_repo.list_upcoming(
            limit=limit, offset=offset, now=now, sort=sort
        )
        items = [EventOut.from_event(e, now=now) for e in events]
        return PaginatedEvents(items=items, total=total, limit=limit, offset=offset)

    async def get_event(self, event_id: str) -> EventOut:
        """Return a single event by id (404 if it does not exist)."""
        event = await self.event_repo.get_by_id(event_id)
        if not event:
            raise NotFoundError("Event not found")
        return EventOut.from_event(event, now=self._clock.now())

    async def search_events(
        self,
        name: str | None = None,
        venue: str | None = None,
        category: EventCategory | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
        min_price: float | None = None,
        max_price: float | None = None,
        include_past: bool = False,
        limit: int = 20,
        offset: int = 0,
        sort: str = "starts_at_asc",
    ) -> PaginatedEvents:
        # Validate filters (client errors -> 422, never a 500)
        if date_from and date_to and ensure_utc(date_from) > ensure_utc(date_to):
            raise ValidationError("date_from must be before date_to")
        if min_price is not None and max_price is not None and min_price > max_price:
            raise ValidationError("min_price must be less than or equal to max_price")

        now = self._clock.now()
        events, total = await self.event_repo.search(
            name=name,
            venue=venue,
            category=category,
            date_from=date_from,
            date_to=date_to,
            min_price=min_price,
            max_price=max_price,
            include_past=include_past,
            limit=limit,
            offset=offset,
            now=now,
            sort=sort,
        )
        items = [EventOut.from_event(e, now=now) for e in events]
        return PaginatedEvents(items=items, total=total, limit=limit, offset=offset)

    async def update_event(self, event_id: str, data: EventUpdate) -> EventOut:
        event = await self.event_repo.get_for_update(event_id)
        if not event:
            raise NotFoundError("Event not found")
        
        # Check event_code change
        if data.event_code and data.event_code != event.event_code:
            existing = await self.event_repo.get_by_code(data.event_code)
            if existing and existing.id != event.id:
                raise EventCodeExistsError()
        
        # Check starts_at change
        if data.starts_at and ensure_utc(data.starts_at) <= ensure_utc(self._clock.now()):
            raise EventDateTimePastError()
        
        # Check total_seats change
        if data.total_seats is not None:
            booked_seats = event.total_seats - event.seats_available
            if data.total_seats < booked_seats:
                raise TotalSeatsBelowBookedError(booked_seats)
            
            # Adjust seats_available by the same delta
            delta = data.total_seats - event.total_seats
            event.seats_available += delta
            event.total_seats = data.total_seats
        
        # Apply updates
        if data.event_code is not None:
            event.event_code = data.event_code
        if data.name is not None:
            event.name = data.name
        if data.venue is not None:
            event.venue = data.venue
        if data.category is not None:
            event.category = data.category
        if data.starts_at is not None:
            event.starts_at = data.starts_at
        if data.ticket_price is not None:
            event.ticket_price = data.ticket_price
        
        event = await self.event_repo.update(event)
        return EventOut.from_event(event, now=self._clock.now())

    async def delete_event(self, event_id: str) -> None:
        event = await self.event_repo.get_by_id(event_id)
        if not event:
            raise NotFoundError("Event not found")
        
        # Check if event has bookings
        has_bookings = await self.event_repo.has_bookings(event_id)
        if has_bookings:
            raise EventHasBookingsError()
        
        await self.event_repo.delete(event)