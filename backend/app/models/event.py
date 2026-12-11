"""Event model."""
from sqlalchemy import String, Numeric, Integer, DateTime, func, text, Enum as SQLEnum, ForeignKey, CheckConstraint, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime
from decimal import Decimal
import uuid
from enum import Enum as PyEnum
from app.models import Base, GUID, utc_now


class EventCategory(PyEnum):
    CONCERT = "concert"
    CONFERENCE = "conference"
    SPORTS = "sports"
    THEATRE = "theatre"


class Event(Base):
    __tablename__ = "events"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    event_code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    venue: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    category: Mapped[EventCategory] = mapped_column(
        SQLEnum(EventCategory, native_enum=False, length=20, create_constraint=True,
                values_callable=lambda enum_cls: [member.value for member in enum_cls], name="ck_events_category"),
        nullable=False, index=True
    )
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    ticket_price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    total_seats: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    seats_available: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_by: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    __table_args__ = (
        CheckConstraint("seats_available <= total_seats", name="ck_available_not_exceed_total"),
        CheckConstraint("total_seats >= 0", name="ck_total_seats_nonneg"),
        CheckConstraint("seats_available >= 0", name="ck_available_seats_nonneg"),
        CheckConstraint("ticket_price >= 0", name="ck_ticket_price_nonneg"),
    )

    creator: Mapped["User"] = relationship(back_populates="created_events", lazy="selectin")
    bookings: Mapped[list["Booking"]] = relationship(back_populates="event", lazy="selectin")