"""Event model."""
from sqlalchemy import String, Numeric, Integer, DateTime, func, text, Enum as SQLEnum, ForeignKey, CheckConstraint, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime
from decimal import Decimal
import uuid
from app.models import Base, GUID, utc_now


class Event(Base):
    __tablename__ = "events"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    event_code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    venue: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    event_datetime: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    ticket_price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    total_seats: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    available_seats: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_by: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    __table_args__ = (
        CheckConstraint("available_seats <= total_seats", name="ck_available_not_exceed_total"),
        CheckConstraint("total_seats >= 0", name="ck_total_seats_nonneg"),
        CheckConstraint("available_seats >= 0", name="ck_available_seats_nonneg"),
        CheckConstraint("ticket_price >= 0", name="ck_ticket_price_nonneg"),
    )

    creator: Mapped["User"] = relationship(back_populates="created_events", lazy="selectin")
    bookings: Mapped[list["Booking"]] = relationship(back_populates="event", lazy="selectin")