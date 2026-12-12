"""Booking service."""
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError
from datetime import timezone
from decimal import Decimal
import uuid
from typing import Optional

from app.models.event import Event
from app.models.booking import Booking, BookingStatus
from app.repositories.booking_repo import BookingRepository
from app.repositories.event_repo import EventRepository
from app.core.clock import Clock
from app.core.exceptions import (
    EventAlreadyStartedError, NotFoundError, InsufficientInventoryError,
)
from app.schemas.booking import BookingCreate, BookingOut


class BookingService:
    """Service layer for booking operations."""

    def __init__(
        self,
        booking_repo: BookingRepository,
        event_repo: EventRepository,
        db: AsyncSession,
        clock: Clock,
    ):
        self.booking_repo = booking_repo
        self.event_repo = event_repo
        self.db = db
        self._clock = clock

    async def book_tickets(
        self, event_id: str, tickets: int, user_id: uuid.UUID
    ) -> Optional[BookingOut]:
        """Book tickets for an event with atomic inventory decrement.

        Rules:
        - event must exist (404 if not found)
        - event must not have started (409 EVENT_ALREADY_STARTED)
        - sufficient inventory must be available (409 INSUFFICIENT_INVENTORY)
        - tickets must be positive integer (validated by schema)
        - atomic inventory decrement: UPDATE ... WHERE seats_available >= :tickets
        - on success: create Booking row, return BookingOut
        - on failure: no state change, no booking row
        """
        # Event must exist
        event = await self.event_repo.get_by_id(event_id)
        if not event:
            raise NotFoundError("Event not found")

        # Event must not have started
        starts_at = event.starts_at
        if starts_at.tzinfo is None:
            starts_at = starts_at.replace(tzinfo=timezone.utc)
        if starts_at <= self._clock.now():
            raise EventAlreadyStartedError()

        # Atomic inventory decrement using UPDATE ... RETURNING
        from sqlalchemy import text
        result = await self.db.execute(
            text(
                "UPDATE events SET seats_available = seats_available - :tickets "
                "WHERE id = :event_id AND seats_available >= :tickets "
                "RETURNING id"
            ),
            {"tickets": tickets, "event_id": event_id},
        )
        updated = result.scalar_one_or_none()

        if updated is None:
            # Insufficient inventory - check how many seats are left
            seats_left = event.seats_available
            raise InsufficientInventoryError(seats_left)

        # Inventory decremented successfully - now create the booking
        # Use the event's current ticket_price at booking time
        ticket_price = event.ticket_price
        total_price = ticket_price * tickets

        booking = Booking(
            event_id=event.id,
            user_id=user_id,
            tickets=tickets,
            ticket_price_at_booking=ticket_price,
            total_price=total_price,
            status=BookingStatus.CONFIRMED,
            booking_time=self._clock.now(),
        )

        try:
            booking = await self.booking_repo.create(booking)
            # Also write BookingHistory row (action booked)
            from app.models.booking_history import BookingHistory
            history = BookingHistory(
                booking_id=booking.id,
                user_id=user_id,
                action="booked",
                timestamp=self._clock.now(),
            )
            self.db.add(history)
            await self.db.flush()
        except IntegrityError:
            # Roll back the seat decrement if booking creation fails
            await self.db.execute(
                text(
                    "UPDATE events SET seats_available = seats_available + :tickets "
                    "WHERE id = :event_id",
                    {"tickets": tickets, "event_id": event_id},
                )
            )
            await self.db.flush()
            raise

        return BookingOut.from_booking(booking)