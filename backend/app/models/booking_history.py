"""Booking history model."""
from sqlalchemy import String, DateTime, func, text, Enum as SQLEnum, ForeignKey, Index, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime
import uuid
from enum import Enum as PyEnum
from typing import Optional
from app.models import Base, GUID, utc_now


class BookingAction(PyEnum):
    BOOKED = "booked"
    CANCELLED = "cancelled"


class BookingHistory(Base):
    __tablename__ = "booking_history"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    booking_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("bookings.id", ondelete="RESTRICT"), nullable=False, index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    action: Mapped[BookingAction] = mapped_column(
        SQLEnum(BookingAction, native_enum=False, length=20, create_constraint=True,
                values_callable=lambda enum_cls: [member.value for member in enum_cls], name="ck_booking_history_action"),
        nullable=False
    )
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    details: Mapped[Optional[dict]] = mapped_column(JSON)

    booking: Mapped["Booking"] = relationship(back_populates="history", lazy="selectin")
    user: Mapped["User"] = relationship(back_populates="booking_history", lazy="selectin")