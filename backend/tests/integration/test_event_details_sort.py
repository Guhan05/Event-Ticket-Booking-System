"""Tests for event detail, sorting and timezone-naive datetime handling.

TDD stage: these tests were written before the implementation changes and
initially failed for the expected reasons (see docstrings).
"""
import pytest
from datetime import timedelta
from decimal import Decimal

from app.core.datetime import utc_now


REGISTER_PAYLOAD = {
    "email": "admin@example.com",
    "password": "SecurePass123!",
    "full_name": "Admin User",
}


async def _admin_headers(client):
    await client.post("/api/auth/register", json=REGISTER_PAYLOAD)
    login = await client.post(
        "/api/auth/login",
        json={"email": REGISTER_PAYLOAD["email"], "password": REGISTER_PAYLOAD["password"]},
    )
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def _event_payload(code, name, price, starts_at, seats=10):
    return {
        "event_code": code,
        "name": name,
        "venue": "Central Park",
        "category": "concert",
        "starts_at": starts_at,
        "ticket_price": price,
        "total_seats": seats,
    }


@pytest.mark.asyncio
async def test_create_event_accepts_naive_datetime(client):
    """A datetime without timezone info (HTML datetime-local) must not 500.

    The browser sends "2027-03-01T18:00:00" (no offset) which pydantic parses
    as a naive datetime, so the validator must not compare it with an
    aware UTC "now".
    """
    headers = await _admin_headers(client)
    naive = (utc_now() + timedelta(days=60)).replace(tzinfo=None).isoformat()

    response = await client.post(
        "/api/events", json=_event_payload("NAIVE001", "Naive DateTime", "25.00", naive), headers=headers
    )

    assert response.status_code == 201
    assert response.json()["has_started"] is False


@pytest.mark.asyncio
async def test_search_accepts_naive_date_range(client):
    """date_from/date_to without timezone must be accepted, not 500."""
    headers = await _admin_headers(client)
    await client.post(
        "/api/events",
        json=_event_payload("NAIVE002", "Naive Search", "25.00",
                            (utc_now() + timedelta(days=10)).replace(tzinfo=None).isoformat()),
        headers=headers,
    )

    response = await client.get(
        "/api/events/search"
        "?date_from=2020-01-01T00:00:00&date_to=2035-01-01T00:00:00",
        headers=headers,
    )

    assert response.status_code == 200
    assert isinstance(response.json()["items"], list)


@pytest.mark.asyncio
async def test_search_inverted_date_range_returns_422(client):
    """date_from after date_to is a client error (422), never a 500."""
    headers = await _admin_headers(client)

    response = await client.get(
        "/api/events/search?date_from=2035-01-01T00:00:00&date_to=2020-01-01T00:00:00",
        headers=headers,
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.asyncio
async def test_search_sort_by_price_ascending(client):
    """sort=price_asc returns events ordered by ascending ticket price."""
    headers = await _admin_headers(client)
    # The cheap event starts later, so price ordering differs from start ordering.
    await client.post("/api/events", json=_event_payload("SORT001", "Cheap", "10.00",
                        (utc_now() + timedelta(days=5)).isoformat()), headers=headers)
    await client.post("/api/events", json=_event_payload("SORT002", "Expensive", "90.00",
                        (utc_now() + timedelta(days=2)).isoformat()), headers=headers)

    response = await client.get("/api/events/search?sort=price_asc", headers=headers)

    assert response.status_code == 200
    prices = [float(item["ticket_price"]) for item in response.json()["items"]]
    assert prices == sorted(prices)


@pytest.mark.asyncio
async def test_search_sort_by_price_descending(client):
    """sort=price_desc returns events ordered by descending ticket price."""
    headers = await _admin_headers(client)
    await client.post("/api/events", json=_event_payload("SORT003", "Cheap2", "15.00",
                        (utc_now() + timedelta(days=3)).isoformat()), headers=headers)
    await client.post("/api/events", json=_event_payload("SORT004", "Expensive2", "120.00",
                        (utc_now() + timedelta(days=9)).isoformat()), headers=headers)

    response = await client.get("/api/events/search?sort=price_desc", headers=headers)

    assert response.status_code == 200
    prices = [float(item["ticket_price"]) for item in response.json()["items"]]
    assert prices == sorted(prices, reverse=True)


@pytest.mark.asyncio
async def test_search_invalid_sort_returns_422(client):
    """Unknown sort key is rejected with 422."""
    headers = await _admin_headers(client)

    response = await client.get("/api/events/search?sort=not_a_sort", headers=headers)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.asyncio
async def test_get_event_details_by_id(client):
    """GET /api/events/{event_id} returns a single event (EventOut)."""
    headers = await _admin_headers(client)
    created = await client.post(
        "/api/events",
        json=_event_payload("DETAIL001", "Single Event", "42.00",
                            (utc_now() + timedelta(days=20)).isoformat(), seats=25),
        headers=headers,
    )
    event_id = created.json()["id"]

    response = await client.get(f"/api/events/{event_id}", headers=headers)

    assert response.status_code == 200
    data = response.json()
    assert data["id"] == event_id
    assert data["event_code"] == "DETAIL001"
    assert data["total_seats"] == 25
    assert data["seats_available"] == 25
    assert data["is_sold_out"] is False
    assert data["has_started"] is False


@pytest.mark.asyncio
async def test_get_event_details_unknown_id_404(client):
    """Unknown event id -> 404."""
    headers = await _admin_headers(client)

    response = await client.get(
        "/api/events/00000000-0000-0000-0000-000000000000", headers=headers
    )

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_add_seats_reports_has_started_for_started_event(client, db_session):
    """add-seats must report has_started computed from starts_at, not hardcoded False."""
    from app.models.event import Event
    from app.models.user import User, UserRole
    from app.core.security import create_access_token, hash_password

    admin = User(
        email="started.admin@example.com",
        hashed_password=hash_password("SecurePass123!"),
        full_name="Started Admin",
        role=UserRole.ADMIN,
    )
    db_session.add(admin)
    await db_session.flush()
    headers = {
        "Authorization": "Bearer "
        + create_access_token(subject=str(admin.id), email=admin.email, role="admin")
    }

    started_event = Event(
        event_code="HASSTARTED1",
        name="Already Started Event",
        venue="Venue",
        category="concert",
        starts_at=utc_now() - timedelta(days=1),
        ticket_price=Decimal("10.00"),
        total_seats=5,
        seats_available=5,
        created_by=admin.id,
    )
    db_session.add(started_event)
    await db_session.flush()

    response = await client.post(
        f"/api/events/{started_event.id}/add-seats",
        json={"seats": 5},
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json()["has_started"] is True
    assert response.json()["total_seats"] == 10
    assert response.json()["seats_available"] == 10