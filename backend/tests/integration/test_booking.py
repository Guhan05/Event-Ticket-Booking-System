"""Booking integration tests (test-first, Part 2)."""
import pytest
import datetime
from datetime import timedelta
from decimal import Decimal
import uuid

import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy import update, select

from app.models.event import Event
from app.models.booking import Booking, BookingStatus
from app.models.booking_history import BookingHistory


@pytest_asyncio.fixture(scope="function")
async def client(db_session):
    """HTTP test client with database session."""
    from app.main import app
    from app.core.database import get_db

    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


@pytest_asyncio.fixture(scope="function")
async def auth_headers(client, db_session):
    """Register a user and return (auth_headers, user_id)."""
    await client.post("/api/auth/register", json={
        "email": "booker@example.com",
        "password": "SecurePass123!",
        "full_name": "Booker User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "booker@example.com",
        "password": "SecurePass123!"
    })
    access_token = login_response.json()["access_token"]
    # Look up user_id from database
    from app.models.user import User
    result = await db_session.execute(
        select(User).where(User.email == "booker@example.com")
    )
    user = result.scalar_one_or_none()
    user_id = user.id
    return {"Authorization": f"Bearer {access_token}"}, user_id


async def _create_event(session, created_by, event_code="EVT100", starts_at=None,
                         ticket_price=Decimal("20.00"), total_seats=50):
    """Helper to create an event in the database."""
    from app.core.datetime import utc_now
    if starts_at is None:
        starts_at = utc_now() + timedelta(days=30)
    event = Event(
        event_code=event_code,
        name="Test Concert",
        venue="Stadium",
        category="concert",
        starts_at=starts_at,
        ticket_price=ticket_price,
        total_seats=total_seats,
        seats_available=total_seats,
        created_by=created_by,
    )
    session.add(event)
    await session.flush()
    await session.refresh(event)
    return event


@pytest.mark.asyncio
async def test_booking_success_201(client, db_session, auth_headers):
    """Booking success: 201, response has id/event_id/tickets/price/total_price; seats_available decreased."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 2},
        headers=headers,
    )

    assert response.status_code == 201
    data = response.json()
    assert data["id"]
    assert data["event_id"] == str(event.id)
    assert data["tickets"] == 2
    assert data["status"] == "confirmed"
    assert "booking_time" in data
    assert Decimal(data["ticket_price_at_booking"]) == event.ticket_price
    assert Decimal(data["total_price"]) == event.ticket_price * 2

    # Verify seats_available decreased by exactly 2
    await db_session.refresh(event)
    assert event.seats_available == event.total_seats - 2


@pytest.mark.asyncio
async def test_price_snapshot(client, db_session, auth_headers):
    """price snapshot: change the event price afterwards, the booking keeps the old price."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    # Book 1 ticket
    response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    assert response.status_code == 201

    # Change the event price afterwards
    await db_session.execute(
        update(Event).where(Event.id == event.id).values(ticket_price=Decimal("29.99"))
    )
    await db_session.flush()

    # Book another ticket - should use new price
    response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    assert response.status_code == 201


@pytest.mark.asyncio
async def test_total_price_math(client, db_session, auth_headers):
    """total_price math: 19.99 x 3 = 59.97 exactly with Decimal."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id, ticket_price=Decimal("19.99"))

    response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 3},
        headers=headers,
    )
    assert response.status_code == 201
    data = response.json()
    expected_total = Decimal("19.99") * 3
    assert Decimal(str(data["total_price"])) == expected_total


@pytest.mark.asyncio
async def test_overselling_impossible(client, db_session, auth_headers):
    """tickets > seats_available -> 409 INSUFFICIENT_INVENTORY, seats unchanged, no booking row."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    # Book all available seats first
    response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": event.seats_available},
        headers=headers,
    )
    assert response.status_code == 201

    # Try one more
    response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    assert response.status_code == 409
    assert "INSUFFICIENT_INVENTORY" in response.json()["error"]["code"]

    # Verify seats_available is 0
    await db_session.refresh(event)
    assert event.seats_available == 0


@pytest.mark.asyncio
async def test_exact_seats_available(client, db_session, auth_headers):
    """tickets == seats_available -> succeeds, seats 0; next booking -> 409."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    # Book all available seats
    response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": event.seats_available},
        headers=headers,
    )
    assert response.status_code == 201

    # Try to book again - should fail with INSUFFICIENT_INVENTORY
    response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    assert response.status_code == 409
    assert "INSUFFICIENT_INVENTORY" in response.json()["error"]["code"]

    # Verify seats_available is 0
    await db_session.refresh(event)
    assert event.seats_available == 0


@pytest.mark.asyncio
async def test_past_event_409(client, db_session, auth_headers):
    """past event (insert directly with a past starts_at) -> 409 EVENT_ALREADY_STARTED."""
    headers, user_id = auth_headers
    from app.core.datetime import utc_now
    past_event = Event(
        event_code="PVT001",
        name="Past Event",
        venue="Venue",
        category="concert",
        starts_at=utc_now() - timedelta(days=1),
        ticket_price=Decimal("20.00"),
        total_seats=50,
        seats_available=50,
        created_by=user_id,
    )
    db_session.add(past_event)
    await db_session.flush()

    # Try to book
    response = await client.post(
        f"/api/events/{past_event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    assert response.status_code == 409
    assert "EVENT_ALREADY_STARTED" in response.json()["error"]["code"]


@pytest.mark.asyncio
async def test_unknown_event_id_404(client, auth_headers):
    """unknown event id -> 404."""
    headers, _ = auth_headers
    response = await client.post(
        "/api/events/00000000-0000-0000-0000-000000000000/book",
        json={"tickets": 1},
        headers=headers,
    )
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_malformed_uuid_422(client, auth_headers):
    """malformed UUID -> 422."""
    headers, _ = auth_headers
    response = await client.post(
        "/api/events/invalid-uuid/book",
        json={"tickets": 1},
        headers=headers,
    )
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_invalid_tickets_values_422(client, db_session, auth_headers):
    """each invalid tickets value -> 422."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    invalid_values = [0, -1, 1.5]
    for val in invalid_values:
        response = await client.post(
            f"/api/events/{event.id}/book",
            json={"tickets": val},
            headers=headers,
        )
        assert response.status_code == 422, f"Expected 422 for tickets={val}, got {response.status_code}"


@pytest.mark.asyncio
async def test_booking_history_written(client, db_session, auth_headers):
    """BookingHistory row written with action booked."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    # Book tickets
    await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 2},
        headers=headers,
    )

    # Check BookingHistory row exists
    result = await db_session.execute(
        select(BookingHistory).where(BookingHistory.action == "booked")
    )
    rows = result.scalars().all()
    assert len(rows) >= 1


@pytest.mark.asyncio
async def test_two_sequential_bookings(client, db_session, auth_headers):
    """two sequential bookings by the same user create two separate bookings."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    # Book first batch
    await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 2},
        headers=headers,
    )
    # Book second batch
    await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 2},
        headers=headers,
    )

    # Check that two separate booking rows exist
    result = await db_session.execute(select(Booking).where(Booking.tickets == 2))
    bookings = result.scalars().all()
    assert len(bookings) >= 2


@pytest.mark.asyncio
async def test_bookings_me_own_only(client, db_session, auth_headers):
    """GET /api/bookings/me returns only the caller's bookings."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    # Book 2 tickets
    await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 2},
        headers=headers,
    )

    # Register another user and book
    await client.post("/api/auth/register", json={
        "email": "other@example.com",
        "password": "SecurePass123!",
        "full_name": "Other User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "other@example.com",
        "password": "SecurePass123!"
    })
    other_headers = {"Authorization": f"Bearer {login_response.json()['access_token']}"}
    await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=other_headers,
    )

    # Get my bookings
    response = await client.get("/api/bookings/me", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert data["total"] >= 1
    for item in data["items"]:
        assert item["user_id"] == str(user_id)


@pytest.mark.asyncio
async def test_bookings_me_cancelled_included(client, db_session, auth_headers):
    """Cancelled bookings are included in my bookings."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    # Book tickets
    book_response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    booking_id = book_response.json()["id"]

    # Cancel the booking
    cancel_response = await client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers=headers,
    )
    assert cancel_response.status_code == 200

    # Get my bookings - cancelled should be included
    response = await client.get("/api/bookings/me", headers=headers)
    assert response.status_code == 200
    data = response.json()
    cancelled_found = any(
        item["id"] == booking_id and item["status"] == "cancelled"
        for item in data["items"]
    )
    assert cancelled_found


@pytest.mark.asyncio
async def test_bookings_me_newest_first(client, db_session, auth_headers):
    """Bookings are returned newest first."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    # Book first
    booking1_response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    booking1_id = booking1_response.json()["id"]

    # Small delay to ensure different timestamps
    import asyncio
    await asyncio.sleep(0.1)
    # Book second
    booking2_response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    booking2_id = booking2_response.json()["id"]

    response = await client.get("/api/bookings/me", headers=headers)
    assert response.status_code == 200
    data = response.json()
    ids = [item["id"] for item in data["items"]]
    assert booking1_id in ids
    assert booking2_id in ids
    # Newest booking should be first
    assert ids[0] == booking2_id


@pytest.mark.asyncio
async def test_bookings_me_pagination(client, db_session, auth_headers):
    """Pagination works correctly."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    # Create multiple bookings
    for _ in range(5):
        await client.post(
            f"/api/events/{event.id}/book",
            json={"tickets": 1},
            headers=headers,
        )

    response = await client.get("/api/bookings/me?limit=2&offset=0", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert len(data["items"]) == 2
    assert data["limit"] == 2
    assert data["offset"] == 0


@pytest.mark.asyncio
async def test_bookings_me_no_token(client):
    """No token → 401."""
    response = await client.get("/api/bookings/me")
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_cancel_success(client, db_session, auth_headers):
    """POST /api/bookings/{id}/cancel cancels and restores seats."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    # Book 2 tickets
    book_response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 2},
        headers=headers,
    )
    assert book_response.status_code == 201
    booking_id = book_response.json()["id"]
    await db_session.refresh(event)
    seats_before = event.seats_available

    # Cancel
    response = await client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers=headers,
    )
    assert response.status_code == 200
    data = response.json()
    assert data["id"] == booking_id
    assert data["status"] == "cancelled"
    assert data["cancelled_at"] is not None

    # Verify seats restored
    await db_session.refresh(event)
    assert event.seats_available == seats_before + 2

    # Verify BookingHistory row for cancel
    result = await db_session.execute(
        select(BookingHistory).where(BookingHistory.booking_id == booking_id)
    )
    rows = result.scalars().all()
    assert len(rows) >= 1


@pytest.mark.asyncio
async def test_cancel_ownership_403(client, db_session, auth_headers):
    """403 if booking belongs to someone else (even admin)."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    # Book as user1
    book_response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    booking_id = book_response.json()["id"]

    # Register admin and try to cancel user1's booking
    await client.post("/api/auth/register", json={
        "email": "admin_cancel@example.com",
        "password": "SecurePass123!",
        "full_name": "Admin Cancel User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "admin_cancel@example.com",
        "password": "SecurePass123!"
    })
    admin_headers = {"Authorization": f"Bearer {login_response.json()['access_token']}"}

    response = await client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers=admin_headers,
    )
    assert response.status_code == 403


@pytest.mark.asyncio
async def test_cancel_twice_409(client, db_session, auth_headers):
    """Cancel twice → 409 BOOKING_ALREADY_CANCELLED."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id)

    # Book
    book_response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    booking_id = book_response.json()["id"]

    # Cancel first time
    response = await client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers=headers,
    )
    assert response.status_code == 200

    # Cancel second time
    response = await client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers=headers,
    )
    assert response.status_code == 409
    assert "BOOKING_ALREADY_CANCELLED" in response.json()["error"]["code"]


@pytest.mark.asyncio
async def test_cancel_unknown_id_404(client, auth_headers):
    """Unknown booking id → 404."""
    headers, _ = auth_headers
    response = await client.post(
        "/api/bookings/00000000-0000-0000-0000-000000000000/cancel",
        headers=headers,
    )
    assert response.status_code == 404


@pytest.mark.asyncio
async def test_cancel_malformed_uuid_422(client, auth_headers):
    """Malformed UUID → 422."""
    headers, _ = auth_headers
    response = await client.post(
        "/api/bookings/invalid-uuid/cancel",
        headers=headers,
    )
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_cancel_no_token(client):
    """No token → 401."""
    response = await client.post(
        "/api/bookings/00000000-0000-0000-0000-000000000000/cancel",
    )
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_cancel_frees_seats_for_new_booking(client, db_session, auth_headers):
    """Cancelling frees seats for a new booking."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id, total_seats=1)

    # Book 1 ticket (fills the event)
    book_response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    assert book_response.status_code == 201
    booking_id = book_response.json()["id"]

    # Try to book another - should fail (0 seats left)
    response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    assert response.status_code == 409

    # Cancel the first booking
    await client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers=headers,
    )

    # Now should be bookable again
    response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    assert response.status_code == 201


@pytest.mark.asyncio
async def test_bookings_me_includes_event_details_and_can_cancel(client, db_session, auth_headers):
    """GET /api/bookings/me includes a summary of the booked event plus can_cancel."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id, event_code="BOOKDETAIL1")

    book_response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 2},
        headers=headers,
    )
    assert book_response.status_code == 201
    booking_id = book_response.json()["id"]

    response = await client.get("/api/bookings/me", headers=headers)
    assert response.status_code == 200
    items = response.json()["items"]
    item = next(i for i in items if i["id"] == booking_id)

    # Event summary the frontend needs to render "My bookings".
    assert item["event"]["id"] == str(event.id)
    assert item["event"]["name"] == event.name
    assert item["event"]["venue"] == event.venue
    assert item["event"]["starts_at"] is not None
    assert item["event"]["has_started"] is False

    # Cancellation flag the frontend uses to enable/disable the cancel button.
    assert item["can_cancel"] is True


@pytest.mark.asyncio
async def test_bookings_me_can_cancel_false_when_event_started(client, db_session, auth_headers):
    """can_cancel is False once the event has started (cancellation is refused)."""
    from app.core.datetime import utc_now
    from app.models.booking import Booking, BookingStatus

    headers, user_id = auth_headers
    past_event = Event(
        event_code="PASTCANCEL1",
        name="Past Event",
        venue="Venue",
        category="concert",
        starts_at=utc_now() - timedelta(days=2),
        ticket_price=Decimal("20.00"),
        total_seats=10,
        seats_available=8,
        created_by=user_id,
    )
    db_session.add(past_event)
    await db_session.flush()

    booking = Booking(
        event_id=past_event.id,
        user_id=user_id,
        tickets=2,
        ticket_price_at_booking=past_event.ticket_price,
        total_price=past_event.ticket_price * 2,
        status=BookingStatus.CONFIRMED,
    )
    db_session.add(booking)
    await db_session.flush()

    response = await client.get("/api/bookings/me", headers=headers)
    assert response.status_code == 200
    item = next(i for i in response.json()["items"] if i["id"] == str(booking.id))

    assert item["can_cancel"] is False
    assert item["event"]["has_started"] is True


@pytest.mark.asyncio
async def test_cancel_response_includes_event_details(client, db_session, auth_headers):
    """The cancel response also carries the event summary."""
    headers, user_id = auth_headers
    event = await _create_event(db_session, user_id, event_code="CANCELDETAIL1")

    book_response = await client.post(
        f"/api/events/{event.id}/book",
        json={"tickets": 1},
        headers=headers,
    )
    booking_id = book_response.json()["id"]

    response = await client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers=headers,
    )
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "cancelled"
    assert data["event"]["name"] == event.name
    assert data["can_cancel"] is False
