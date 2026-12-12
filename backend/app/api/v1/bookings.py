"""Bookings routes."""
from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession
import uuid
from typing import Optional
from app.core.database import get_db
from app.schemas.booking import BookingOut, PaginatedBooking
from app.services.booking_service import BookingService
from app.repositories.booking_repo import BookingRepository
from app.repositories.event_repo import EventRepository
from app.core.clock import Clock
from app.api.deps import get_clock, get_current_user
from app.models.event import EventCategory

router = APIRouter()


def get_booking_service(
    db: AsyncSession = Depends(get_db), clock: Clock = Depends(get_clock)
) -> BookingService:
    return BookingService(
        BookingRepository(db),
        EventRepository(db),
        db,
        clock,
    )


@router.get("/me", response_model=PaginatedBooking)
async def get_my_bookings(
    limit: Optional[int] = 20,
    offset: Optional[int] = 0,
    service: BookingService = Depends(get_booking_service),
    current_user = Depends(get_current_user),
):
    """Get the current user's bookings, newest first, paginated."""
    bookings = await service.get_my_bookings(
        str(current_user.id), limit=limit or 20, offset=offset or 0
    )
    total = await service.count_my_bookings(str(current_user.id))
    return PaginatedBooking(
        items=[BookingOut.from_booking(b) for b in bookings],
        total=total,
        limit=limit or 20,
        offset=offset or 0,
    )


@router.post("/{booking_id}/cancel", response_model=BookingOut)
async def cancel_booking(
    booking_id: uuid.UUID,
    service: BookingService = Depends(get_booking_service),
    current_user = Depends(get_current_user),
):
    """Cancel a booking (owner only)."""
    return await service.cancel_booking(str(booking_id), current_user.id)
