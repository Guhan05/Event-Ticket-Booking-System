"""Stage 1: Integration tests for database models (require real PostgreSQL)."""
import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy import select
from app.models.user import User, UserRole
from app.models.event import Event, EventCategory
from app.models.booking import Booking, BookingStatus
from app.core.datetime import utc_now


@pytest.mark.asyncio
async def test_user_can_be_created(db_session):
    """A user can be created successfully."""
    user = User(
        email="test@example.com",
        hashed_password="hashed_password",
        full_name="Test User",
        role=UserRole.USER,
    )
    db_session.add(user)
    await db_session.flush()
    await db_session.refresh(user)

    assert user.id is not None
    assert user.email == "test@example.com"
    assert user.role == UserRole.USER
    assert user.created_at is not None


@pytest.mark.asyncio
async def test_duplicate_email_raises_integrity_error(db_session):
    """Duplicate email raises IntegrityError."""
    user1 = User(
        email="dup@example.com",
        hashed_password="hashed_password",
        full_name="First User",
        role=UserRole.USER,
    )
    user2 = User(
        email="dup@example.com",
        hashed_password="hashed_password",
        full_name="Second User",
        role=UserRole.USER,
    )
    db_session.add(user1)
    await db_session.flush()

    db_session.add(user2)
    with pytest.raises(IntegrityError):
        await db_session.flush()


@pytest.mark.asyncio
async def test_event_can_be_created(db_session):
    """An event can be created successfully."""
    user = User(
        email="organizer@example.com",
        hashed_password="hashed_password",
        full_name="Organizer",
        role=UserRole.ADMIN,
    )
    db_session.add(user)
    await db_session.flush()

    event = Event(
        event_code="EVT001",
        name="Test Concert",
        venue="Main Stadium",
        category=EventCategory.CONCERT,
        starts_at=utc_now() + __import__('datetime').timedelta(days=30),
        ticket_price=99.99,
        total_seats=100,
        seats_available=100,
        created_by=user.id,
    )
    db_session.add(event)
    await db_session.flush()
    await db_session.refresh(event)

    assert event.id is not None
    assert event.event_code == "EVT001"
    assert event.seats_available == 100
    assert event.created_at is not None


@pytest.mark.asyncio
async def test_duplicate_event_code_raises_integrity_error(db_session):
    """Duplicate event code raises IntegrityError."""
    user = User(
        email="organizer@example.com",
        hashed_password="hashed_password",
        full_name="Organizer",
        role=UserRole.ADMIN,
    )
    db_session.add(user)
    await db_session.flush()

    event1 = Event(
        event_code="EVT001",
        name="Event 1",
        venue="Venue A",
        category=EventCategory.CONCERT,
        starts_at=utc_now() + __import__('datetime').timedelta(days=30),
        ticket_price=50.00,
        total_seats=50,
        seats_available=50,
        created_by=user.id,
    )
    event2 = Event(
        event_code="EVT001",
        name="Event 2",
        venue="Venue B",
        category=EventCategory.CONFERENCE,
        starts_at=utc_now() + __import__('datetime').timedelta(days=60),
        ticket_price=100.00,
        total_seats=100,
        seats_available=100,
        created_by=user.id,
    )
    db_session.add(event1)
    await db_session.flush()

    db_session.add(event2)
    with pytest.raises(IntegrityError):
        await db_session.flush()


@pytest.mark.asyncio
async def test_seats_available_exceeds_total_seats_violates_check(db_session):
    """seats_available > total_seats violates CHECK constraint."""
    user = User(
        email="organizer@example.com",
        hashed_password="hashed_password",
        full_name="Organizer",
        role=UserRole.ADMIN,
    )
    db_session.add(user)
    await db_session.flush()

    event = Event(
        event_code="EVT002",
        name="Bad Event",
        venue="Venue",
        category=EventCategory.CONCERT,
        starts_at=utc_now() + __import__('datetime').timedelta(days=30),
        ticket_price=50.00,
        total_seats=100,
        seats_available=150,  # Exceeds total_seats
        created_by=user.id,
    )
    db_session.add(event)
    with pytest.raises(Exception) as exc_info:
        await db_session.flush()
    # Check it's a constraint violation
    assert "ck_available_not_exceed_total" in str(exc_info.value) or "check constraint" in str(exc_info.value).lower()


@pytest.mark.asyncio
async def test_tickets_zero_violates_check(db_session):
    """tickets = 0 violates CHECK constraint (tickets >= 1)."""
    user = User(
        email="buyer@example.com",
        hashed_password="hashed_password",
        full_name="Buyer",
        role=UserRole.USER,
    )
    db_session.add(user)
    await db_session.flush()

    organizer = User(
        email="organizer@example.com",
        hashed_password="hashed_password",
        full_name="Organizer",
        role=UserRole.ADMIN,
    )
    db_session.add(organizer)
    await db_session.flush()

    event = Event(
        event_code="EVT003",
        name="Event",
        venue="Venue",
        category=EventCategory.CONCERT,
        starts_at=utc_now() + __import__('datetime').timedelta(days=30),
        ticket_price=50.00,
        total_seats=100,
        seats_available=100,
        created_by=organizer.id,
    )
    db_session.add(event)
    await db_session.flush()

    booking = Booking(
        user_id=user.id,
        event_id=event.id,
        tickets=0,  # Violates CHECK tickets >= 1
        ticket_price_at_booking=50.00,
        total_price=0.00,
        status=BookingStatus.CONFIRMED,
    )
    db_session.add(booking)
    with pytest.raises(Exception) as exc_info:
        await db_session.flush()
    # Check it's a constraint violation
    assert "ck_tickets_positive" in str(exc_info.value) or "check constraint" in str(exc_info.value).lower()


@pytest.mark.asyncio
async def test_booking_stores_unit_price_and_total_price(db_session):
    """A booking stores ticket_price_at_booking and total_price correctly."""
    user = User(
        email="buyer@example.com",
        hashed_password="hashed_password",
        full_name="Buyer",
        role=UserRole.USER,
    )
    db_session.add(user)
    await db_session.flush()

    organizer = User(
        email="organizer@example.com",
        hashed_password="hashed_password",
        full_name="Organizer",
        role=UserRole.ADMIN,
    )
    db_session.add(organizer)
    await db_session.flush()

    event = Event(
        event_code="EVT004",
        name="Paid Event",
        venue="Venue",
        category=EventCategory.CONCERT,
        starts_at=utc_now() + __import__('datetime').timedelta(days=30),
        ticket_price=75.50,
        total_seats=100,
        seats_available=100,
        created_by=organizer.id,
    )
    db_session.add(event)
    await db_session.flush()

    booking = Booking(
        user_id=user.id,
        event_id=event.id,
        tickets=3,
        ticket_price_at_booking=event.ticket_price,
        total_price=event.ticket_price * 3,
        status=BookingStatus.CONFIRMED,
    )
    db_session.add(booking)
    await db_session.flush()
    await db_session.refresh(booking)

    assert booking.ticket_price_at_booking == 75.50
    assert booking.total_price == 226.50
    assert booking.tickets == 3


@pytest.mark.asyncio
async def test_deleting_event_with_bookings_blocked(db_session):
    """Deleting an event that has bookings is blocked by RESTRICT FK."""
    user = User(
        email="buyer@example.com",
        hashed_password="hashed_password",
        full_name="Buyer",
        role=UserRole.USER,
    )
    db_session.add(user)
    await db_session.flush()

    organizer = User(
        email="organizer@example.com",
        hashed_password="hashed_password",
        full_name="Organizer",
        role=UserRole.ADMIN,
    )
    db_session.add(organizer)
    await db_session.flush()

    event = Event(
        event_code="EVT005",
        name="Event With Bookings",
        venue="Venue",
        category=EventCategory.CONCERT,
        starts_at=utc_now() + __import__('datetime').timedelta(days=30),
        ticket_price=50.00,
        total_seats=100,
        seats_available=99,
        created_by=organizer.id,
    )
    db_session.add(event)
    await db_session.flush()

    booking = Booking(
        user_id=user.id,
        event_id=event.id,
        tickets=1,
        ticket_price_at_booking=50.00,
        total_price=50.00,
        status=BookingStatus.CONFIRMED,
    )
    db_session.add(booking)
    await db_session.flush()

    # Try to delete the event - should be blocked by RESTRICT FK
    from sqlalchemy.exc import IntegrityError
    await db_session.delete(event)
    with pytest.raises(IntegrityError):
        await db_session.flush()


# ===== Part C: cancelled_at tests =====

@pytest.mark.asyncio
async def test_booking_has_cancelled_at_nullable(db_session):
    """Booking model should have cancelled_at field that defaults to None."""
    user = User(
        email="buyer@example.com",
        hashed_password="hashed_password",
        full_name="Buyer",
        role=UserRole.USER,
    )
    db_session.add(user)
    await db_session.flush()

    organizer = User(
        email="organizer@example.com",
        hashed_password="hashed_password",
        full_name="Organizer",
        role=UserRole.ADMIN,
    )
    db_session.add(organizer)
    await db_session.flush()

    event = Event(
        event_code="EVT006",
        name="Event for Cancel",
        venue="Venue",
        category=EventCategory.CONCERT,
        starts_at=utc_now() + __import__('datetime').timedelta(days=30),
        ticket_price=50.00,
        total_seats=100,
        seats_available=100,
        created_by=organizer.id,
    )
    db_session.add(event)
    await db_session.flush()

    booking = Booking(
        user_id=user.id,
        event_id=event.id,
        tickets=2,
        ticket_price_at_booking=50.00,
        total_price=100.00,
        status=BookingStatus.CONFIRMED,
    )
    db_session.add(booking)
    await db_session.flush()
    await db_session.refresh(booking)

    # cancelled_at should exist and default to None
    assert hasattr(booking, 'cancelled_at')
    assert booking.cancelled_at is None


@pytest.mark.asyncio
async def test_booking_cancelled_at_can_be_set(db_session):
    """Booking cancelled_at should be settable when cancelled."""
    user = User(
        email="buyer2@example.com",
        hashed_password="hashed_password",
        full_name="Buyer2",
        role=UserRole.USER,
    )
    db_session.add(user)
    await db_session.flush()

    organizer = User(
        email="organizer2@example.com",
        hashed_password="hashed_password",
        full_name="Organizer2",
        role=UserRole.ADMIN,
    )
    db_session.add(organizer)
    await db_session.flush()

    event = Event(
        event_code="EVT007",
        name="Event for Cancel",
        venue="Venue",
        category=EventCategory.CONCERT,
        starts_at=utc_now() + __import__('datetime').timedelta(days=30),
        ticket_price=50.00,
        total_seats=100,
        seats_available=100,
        created_by=organizer.id,
    )
    db_session.add(event)
    await db_session.flush()

    booking = Booking(
        user_id=user.id,
        event_id=event.id,
        tickets=1,
        ticket_price_at_booking=50.00,
        total_price=50.00,
        status=BookingStatus.CONFIRMED,
    )
    db_session.add(booking)
    await db_session.flush()
    await db_session.refresh(booking)

    # Set cancelled_at
    cancel_time = utc_now()
    booking.cancelled_at = cancel_time
    booking.status = BookingStatus.CANCELLED
    await db_session.flush()
    await db_session.refresh(booking)

    assert booking.cancelled_at is not None
    assert booking.cancelled_at == cancel_time
    assert booking.status == BookingStatus.CANCELLED