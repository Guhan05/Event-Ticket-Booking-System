"""Events routes."""
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
import uuid
from typing import Optional, Literal
from datetime import datetime
from app.core.database import get_db
from app.schemas.event import EventCreate, EventUpdate, EventOut, PaginatedEvents
from app.schemas.booking import BookingCreate, BookingOut, AddSeats
from app.services.event_service import EventService
from app.services.booking_service import BookingService
from app.repositories.event_repo import EventRepository, SORT_KEYS
from app.repositories.booking_repo import BookingRepository
from app.core.clock import Clock, get_clock
from app.api.deps import get_clock, get_current_user, require_admin
from app.models.event import EventCategory

router = APIRouter()

EventSort = Literal[
    "starts_at_asc",
    "starts_at_desc",
    "price_asc",
    "price_desc",
    "name_asc",
    "name_desc",
]


def get_event_service(db: AsyncSession = Depends(get_db), clock: Clock = Depends(get_clock)) -> EventService:
    return EventService(EventRepository(db), clock)


@router.post("", response_model=EventOut, status_code=status.HTTP_201_CREATED)
async def create_event(
    event_data: EventCreate,
    service: EventService = Depends(get_event_service),
    current_user = Depends(require_admin),
):
    """Create a new event (admin only)."""
    return await service.create_event(event_data, current_user.id)


@router.get("", response_model=PaginatedEvents)
async def list_upcoming_events(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    sort: EventSort = "starts_at_asc",
    service: EventService = Depends(get_event_service),
    current_user = Depends(get_current_user),
):
    """List upcoming events (any authenticated user)."""
    return await service.list_upcoming_events(limit=limit, offset=offset, sort=sort)


@router.get("/search", response_model=PaginatedEvents)
async def search_events(
    name: Optional[str] = None,
    venue: Optional[str] = None,
    category: Optional[EventCategory] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    include_past: bool = False,
    sort: EventSort = "starts_at_asc",
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    service: EventService = Depends(get_event_service),
    current_user = Depends(get_current_user),
):
    """Search events with filters (any authenticated user)."""
    return await service.search_events(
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
        sort=sort,
    )


@router.get("/{event_id}", response_model=EventOut)
async def get_event(
    event_id: uuid.UUID,
    service: EventService = Depends(get_event_service),
    current_user = Depends(get_current_user),
):
    """Get a single event by id (any authenticated user)."""
    return await service.get_event(str(event_id))


@router.put("/{event_id}", response_model=EventOut)
async def update_event(
    event_id: str,
    event_data: EventUpdate,
    service: EventService = Depends(get_event_service),
    current_user = Depends(require_admin),
):
    """Update an event (admin only)."""
    return await service.update_event(event_id, event_data)


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_event(
    event_id: str,
    service: EventService = Depends(get_event_service),
    current_user = Depends(require_admin),
):
    """Delete an event (admin only)."""
    await service.delete_event(event_id)
    return None


@router.post("/{event_id}/book", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
async def book_tickets(
    event_id: uuid.UUID,
    booking_data: BookingCreate,
    current_user = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    clock: Clock = Depends(get_clock),
):
    """Book tickets for an event (any authenticated user)."""
    booking_service = BookingService(
        BookingRepository(db),
        EventRepository(db),
        db,
        clock,
    )
    booking = await booking_service.book_tickets(
        event_id=str(event_id),
        tickets=booking_data.tickets,
        user_id=current_user.id,
    )
    return booking


@router.post("/{event_id}/add-seats", response_model=EventOut)
async def add_seats(
    event_id: uuid.UUID,
    seats_data: AddSeats,
    current_user = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
    clock: Clock = Depends(get_clock),
):
    """Add seats to an event (admin only)."""
    from sqlalchemy import text
    result = await db.execute(
        text(
            "UPDATE events SET total_seats = total_seats + :seats, "
            "seats_available = seats_available + :seats "
            "WHERE id = :event_id "
            "RETURNING id, event_code, name, venue, category, starts_at, "
            "ticket_price, total_seats, seats_available, created_by, "
            "created_at, updated_at"
        ),
        {"seats": seats_data.seats, "event_id": str(event_id)},
    )
    row = result.fetchone()
    if row is None:
        from app.core.exceptions import NotFoundError
        raise NotFoundError("Event not found")
    await db.flush()
    return EventOut(
        id=row[0],
        event_code=row[1],
        name=row[2],
        venue=row[3],
        category=row[4],
        starts_at=row[5],
        ticket_price=row[6],
        total_seats=row[7],
        seats_available=row[8],
        is_sold_out=row[8] == 0,
        has_started=row[5] <= clock.now(),
    )