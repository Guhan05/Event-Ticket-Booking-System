"""Booking repository."""
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload, joinedload
from datetime import datetime
from typing import Optional, List, Tuple
from app.models.booking import Booking, BookingStatus


class BookingRepository:
    """Repository for booking data access."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_id(self, booking_id: str) -> Booking | None:
        result = await self.db.execute(
            select(Booking).options(joinedload(Booking.event)).where(Booking.id == booking_id)
        )
        return result.unique().scalar_one_or_none()

    async def get_for_update(self, booking_id: str) -> Booking | None:
        result = await self.db.execute(
            select(Booking).where(Booking.id == booking_id).with_for_update()
        )
        return result.scalar_one_or_none()

    async def get_by_user(
        self, user_id: str, limit: int = 20, offset: int = 0
    ) -> List[Booking]:
        result = await self.db.execute(
            select(Booking)
            .options(joinedload(Booking.event))
            .where(Booking.user_id == user_id)
            .order_by(Booking.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
        return result.unique().scalars().all()

    async def count_by_user(self, user_id: str) -> int:
        result = await self.db.execute(
            select(func.count()).select_from(Booking).where(Booking.user_id == user_id)
        )
        return result.scalar() or 0

    async def get_by_event_and_user(
        self, event_id: str, user_id: str
    ) -> Booking | None:
        result = await self.db.execute(
            select(Booking).where(
                Booking.event_id == event_id, Booking.user_id == user_id
            )
        )
        return result.scalar_one_or_none()

    async def get_by_event(self, event_id: str) -> List[Booking]:
        result = await self.db.execute(select(Booking).where(Booking.event_id == event_id))
        return result.scalars().all()

    async def get_confirmed_by_event(self, event_id: str) -> List[Booking]:
        result = await self.db.execute(
            select(Booking).where(
                Booking.event_id == event_id, Booking.status == BookingStatus.CONFIRMED
            )
        )
        return result.scalars().all()

    async def has_bookings(self, event_id: str) -> bool:
        result = await self.db.execute(
            select(func.count()).select_from(Booking).where(Booking.event_id == event_id)
        )
        count = result.scalar() or 0
        return count > 0

    async def exists_by_event_and_user(
        self, event_id: str, user_id: str
    ) -> bool:
        result = await self.db.execute(
            select(func.count()).select_from(Booking).where(
                Booking.event_id == event_id, Booking.user_id == user_id
            )
        )
        count = result.scalar() or 0
        return count > 0

    async def create(self, booking: Booking) -> Booking:
        self.db.add(booking)
        await self.db.flush()
        await self.db.refresh(booking)
        return booking

    async def update(self, booking: Booking) -> Booking:
        await self.db.flush()
        await self.db.refresh(booking)
        return booking