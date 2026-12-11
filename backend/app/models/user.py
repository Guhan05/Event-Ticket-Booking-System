"""User model."""
from sqlalchemy import String, Boolean, DateTime, func, text, Enum as SQLEnum, ForeignKey, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime
import uuid
from enum import Enum as PyEnum
from app.models import Base, GUID, utc_now


class UserRole(PyEnum):
    USER = "user"
    ADMIN = "admin"


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        SQLEnum(UserRole, native_enum=False, length=20, create_constraint=True,
                values_callable=lambda enum_cls: [member.value for member in enum_cls], name="ck_users_role"),
        default=UserRole.USER, nullable=False, index=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    bookings: Mapped[list["Booking"]] = relationship(back_populates="user", lazy="selectin")
    created_events: Mapped[list["Event"]] = relationship(back_populates="creator", lazy="selectin")
    booking_history: Mapped[list["BookingHistory"]] = relationship(back_populates="user", lazy="selectin")
    refresh_tokens: Mapped[list["RefreshToken"]] = relationship(back_populates="user", lazy="selectin", cascade="all, delete-orphan")