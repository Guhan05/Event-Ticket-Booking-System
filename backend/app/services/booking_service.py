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
from app.core.datetime import ensure_utc
from app.core.exceptions import (
    EventAlreadyStartedError, NotFoundError, InsufficientInventoryError,
    BookingAlreadyCancelledError,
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
        starts_at = ensure_utc(event.starts_at)
        if starts_at <= ensure_utc(self._clock.now()):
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

        return BookingOut.from_booking(booking, event=event, now=self._clock.now())

    async def cancel_booking(
        self, booking_id: str, user_id: uuid.UUID
    ) -> Optional[BookingOut]:
        """Cancel a booking and restore seats.

        Rules:
        - booking must exist (404 if not found)
        - booking must belong to user_id (403 if not)
        - booking must not be already cancelled (409 BOOKING_ALREADY_CANCELLED)
        - event must not have started (409 EVENT_ALREADY_STARTED)
        - lock booking row first (SELECT ... FOR UPDATE)
        - set status cancelled, cancelled_at from clock
        - restore seats with atomic UPDATE (seats_available + tickets)
        - write BookingHistory row (action cancelled)
        - all in the request transaction
        """
        # Lock the booking row
        booking = await self.booking_repo.get_for_update(booking_id)
        if not booking:
            raise NotFoundError("Booking not found")

        # Ownership check
        if booking.user_id != user_id:
            from app.core.exceptions import ForbiddenError
            raise ForbiddenError("Booking belongs to another user")

        # Already cancelled?
        if booking.status == BookingStatus.CANCELLED:
            raise BookingAlreadyCancelledError()

        # Event must not have started
        event = await self.event_repo.get_by_id(str(booking.event_id))
        if not event:
            raise NotFoundError("Event not found")
        starts_at = ensure_utc(event.starts_at)
        if starts_at <= ensure_utc(self._clock.now()):
            raise EventAlreadyStartedError()

        # Cancel the booking
        booking.status = BookingStatus.CANCELLED
        booking.cancelled_at = self._clock.now()
        booking = await self.booking_repo.update(booking)

        # Restore seats with atomic UPDATE
        from sqlalchemy import text
        await self.db.execute(
            text(
                "UPDATE events SET seats_available = seats_available + :tickets "
                "WHERE id = :event_id"
            ),
            {"tickets": booking.tickets, "event_id": str(booking.event_id)},
        )
        await self.db.flush()

        # Write BookingHistory row (action cancelled)
        from app.models.booking_history import BookingHistory
        history = BookingHistory(
            booking_id=booking.id,
            user_id=user_id,
            action="cancelled",
            timestamp=self._clock.now(),
        )
        self.db.add(history)
        await self.db.flush()

        return BookingOut.from_booking(booking, event=event, now=self._clock.now())

    async def get_my_bookings(
        self, user_id: str, limit: int = 20, offset: int = 0
    ) -> list:
        return await self.booking_repo.get_by_user(user_id, limit=limit, offset=offset)

    async def get_my_bookings_out(
        self, user_id: str, limit: int = 20, offset: int = 0
    ) -> list:
        """My bookings serialised with event summary and can_cancel flag."""
        now = ensure_utc(self._clock.now())
        bookings = await self.booking_repo.get_by_user(user_id, limit=limit, offset=offset)
        return [
            BookingOut.from_booking(
                booking,
                event=getattr(booking, "event", None),
                now=now,
            )
            for booking in bookings
        ]

    async def count_my_bookings(self, user_id: str) -> int:
        return await self.booking_repo.count_by_user(user_id)