"""Event repository."""
from sqlalchemy import select, func, and_, or_, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload, joinedload
from datetime import datetime
from typing import Optional, List, Tuple
from app.models.event import Event, EventCategory


class EventRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_id(self, event_id: str) -> Event | None:
        result = await self.db.execute(select(Event).where(Event.id == event_id))
        return result.scalar_one_or_none()

    async def get_by_code(self, code: str) -> Event | None:
        result = await self.db.execute(select(Event).where(Event.event_code == code))
        return result.scalar_one_or_none()

    async def get_for_update(self, event_id: str) -> Event | None:
        result = await self.db.execute(select(Event).where(Event.id == event_id).with_for_update())
        return result.scalar_one_or_none()

    async def create(self, event: Event) -> Event:
        self.db.add(event)
        await self.db.flush()
        await self.db.refresh(event)
        return event

    async def update(self, event: Event) -> Event:
        await self.db.flush()
        await self.db.refresh(event)
        return event

    async def delete(self, event: Event) -> None:
        await self.db.delete(event)
        await self.db.flush()

    async def list_upcoming(
        self,
        limit: int = 20,
        offset: int = 0,
        now: datetime | None = None,
    ) -> Tuple[List[Event], int]:
        now = now or datetime.now(timezone.utc)
        query = select(Event).where(Event.starts_at > now).order_by(Event.starts_at)
        count_query = select(func.count()).select_from(Event).where(Event.starts_at > now)
        
        result = await self.db.execute(query.offset(offset).limit(limit))
        events = result.scalars().all()
        
        total = await self.db.execute(count_query)
        total_count = total.scalar() or 0
        
        return list(events), total_count

    async def search(
        self,
        name: Optional[str] = None,
        venue: Optional[str] = None,
        category: Optional[EventCategory] = None,
        date_from: Optional[datetime] = None,
        date_to: Optional[datetime] = None,
        min_price: Optional[float] = None,
        max_price: Optional[float] = None,
        include_past: bool = False,
        limit: int = 20,
        offset: int = 0,
        now: datetime | None = None,
    ) -> Tuple[List[Event], int]:
        filters = []
        
        if not include_past:
            filters.append(Event.starts_at > (now or datetime.now(timezone.utc)))
        
        if name:
            escaped_name = name.replace('%', r'\%').replace('_', r'\_')
            filters.append(Event.name.ilike(f"%{escaped_name}%"))
        
        if venue:
            escaped_venue = venue.replace('%', r'\%').replace('_', r'\_')
            filters.append(Event.venue.ilike(f"%{escaped_venue}%"))
        
        if category:
            filters.append(Event.category == category)
        
        if date_from:
            filters.append(Event.starts_at >= date_from)
        
        if date_to:
            filters.append(Event.starts_at < date_to)
        
        if min_price is not None:
            filters.append(Event.ticket_price >= min_price)
        
        if max_price is not None:
            filters.append(Event.ticket_price <= max_price)
        
        query = select(Event).where(and_(*filters)).order_by(Event.starts_at)
        count_query = select(func.count()).select_from(Event).where(and_(*filters))
        
        result = await self.db.execute(query.offset(offset).limit(limit))
        events = result.scalars().all()
        
        total = await self.db.execute(count_query)
        total_count = total.scalar() or 0
        
        return list(events), total_count

    async def has_bookings(self, event_id: str) -> bool:
        from app.models.booking import Booking
        result = await self.db.execute(
            select(func.count()).select_from(Booking).where(Booking.event_id == event_id)
        )
        count = result.scalar() or 0
        return count > 0