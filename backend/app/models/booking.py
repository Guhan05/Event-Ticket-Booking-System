"""Booking model."""
from sqlalchemy import String, Numeric, Integer, DateTime, func, text, Enum as SQLEnum, ForeignKey, CheckConstraint, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime
from decimal import Decimal
import uuid
from enum import Enum as PyEnum
from app.models import Base, GUID, utc_now


class BookingStatus(PyEnum):
    CONFIRMED = "confirmed"
    CANCELLED = "cancelled"


class Booking(Base):
    __tablename__ = "bookings"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    event_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("events.id", ondelete="RESTRICT"), nullable=False, index=True)
    tickets: Mapped[int] = mapped_column(Integer, nullable=False)
    ticket_price_at_booking: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    total_price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    booking_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    status: Mapped[BookingStatus] = mapped_column(
        SQLEnum(BookingStatus, native_enum=False, length=20, create_constraint=True,
                values_callable=lambda enum_cls: [member.value for member in enum_cls], name="ck_bookings_status"),
        default=BookingStatus.CONFIRMED, nullable=False, index=True
    )
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    __table_args__ = (
        CheckConstraint("tickets > 0", name="ck_tickets_positive"),
        CheckConstraint("ticket_price_at_booking >= 0", name="ck_ticket_price_booking_nonneg"),
        CheckConstraint("total_price >= 0", name="ck_total_price_nonneg"),
    )

    user: Mapped["User"] = relationship(back_populates="bookings", lazy="selectin")
    event: Mapped["Event"] = relationship(back_populates="bookings", lazy="selectin")
    history: Mapped[list["BookingHistory"]] = relationship(back_populates="booking", lazy="selectin")