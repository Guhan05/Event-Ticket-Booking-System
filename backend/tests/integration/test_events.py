"""Stage 3: Integration tests for Events API (require real PostgreSQL)."""
import pytest
from datetime import timedelta
from app.core.datetime import utc_now


@pytest.mark.asyncio
async def test_create_event_admin(client):
    """Admin can create a new event (201)."""
    # Register admin
    await client.post("/api/auth/register", json={
        "email": "admin@example.com",
        "password": "SecurePass123!",
        "full_name": "Admin User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "admin@example.com",
        "password": "SecurePass123!"
    })
    access_token = login_response.json()["access_token"]
    headers = {"Authorization": f"Bearer {access_token}"}
    
    event_data = {
        "event_code": "EVT001",
        "name": "Test Concert",
        "venue": "Main Stadium",
        "category": "concert",
        "starts_at": (utc_now() + timedelta(days=30)).isoformat(),
        "ticket_price": "99.99",
        "total_seats": 100,
    }
    response = await client.post("/api/events", json=event_data, headers=headers)
    assert response.status_code == 201
    data = response.json()
    assert data["event_code"] == "EVT001"
    assert data["name"] == "Test Concert"
    assert data["seats_available"] == 100


@pytest.mark.asyncio
async def test_create_event_duplicate_code(client):
    """Duplicate event_code returns 409."""
    # Register admin
    await client.post("/api/auth/register", json={
        "email": "admin@example.com",
        "password": "SecurePass123!",
        "full_name": "Admin User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "admin@example.com",
        "password": "SecurePass123!"
    })
    access_token = login_response.json()["access_token"]
    headers = {"Authorization": f"Bearer {access_token}"}
    
    event_data = {
        "event_code": "EVT001",
        "name": "Test Concert",
        "venue": "Main Stadium",
        "category": "concert",
        "starts_at": (utc_now() + timedelta(days=30)).isoformat(),
        "ticket_price": "99.99",
        "total_seats": 100,
    }
    await client.post("/api/events", json=event_data, headers=headers)
    response = await client.post("/api/events", json=event_data, headers=headers)
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "EVENT_CODE_EXISTS"


@pytest.mark.asyncio
async def test_list_upcoming_events(client):
    """Any authenticated user can list upcoming events."""
    # Register user
    await client.post("/api/auth/register", json={
        "email": "testuser@example.com",
        "password": "SecurePass123!",
        "full_name": "Test User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "testuser@example.com",
        "password": "SecurePass123!"
    })
    access_token = login_response.json()["access_token"]
    headers = {"Authorization": f"Bearer {access_token}"}
    
    response = await client.get("/api/events?limit=20&offset=0", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert "items" in data
    assert "total" in data
    assert data["limit"] == 20
    assert data["offset"] == 0


@pytest.mark.asyncio
async def test_search_events_name_filter(client):
    """Search events by name filter (case-insensitive)."""
    # Register user
    await client.post("/api/auth/register", json={
        "email": "testuser@example.com",
        "password": "SecurePass123!",
        "full_name": "Test User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "testuser@example.com",
        "password": "SecurePass123!"
    })
    access_token = login_response.json()["access_token"]
    headers = {"Authorization": f"Bearer {access_token}"}
    
    response = await client.get("/api/events/search?name=concert", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert "items" in data


@pytest.mark.asyncio
async def test_search_events_venue_filter(client):
    """Search events by venue filter."""
    # Register user
    await client.post("/api/auth/register", json={
        "email": "testuser@example.com",
        "password": "SecurePass123!",
        "full_name": "Test User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "testuser@example.com",
        "password": "SecurePass123!"
    })
    access_token = login_response.json()["access_token"]
    headers = {"Authorization": f"Bearer {access_token}"}
    
    response = await client.get("/api/events/search?venue=Main", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert "items" in data


@pytest.mark.asyncio
async def test_update_event_admin(client):
    """Admin can update an event."""
    # Register admin
    await client.post("/api/auth/register", json={
        "email": "admin@example.com",
        "password": "SecurePass123!",
        "full_name": "Admin User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "admin@example.com",
        "password": "SecurePass123!"
    })
    access_token = login_response.json()["access_token"]
    headers = {"Authorization": f"Bearer {access_token}"}
    
    # First create an event
    event_data = {
        "event_code": "EVT001",
        "name": "Test Concert",
        "venue": "Main Stadium",
        "category": "concert",
        "starts_at": (utc_now() + timedelta(days=30)).isoformat(),
        "ticket_price": "99.99",
        "total_seats": 100,
    }
    create_response = await client.post("/api/events", json=event_data, headers=headers)
    event_id = create_response.json()["id"]
    
    # Now update it
    update_data = {
        "total_seats": 150,
    }
    response = await client.put(f"/api/events/{event_id}", json=update_data, headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert data["total_seats"] == 150


@pytest.mark.asyncio
async def test_delete_event_admin(client):
    """Admin can delete an event with no bookings (204)."""
    # Register admin
    await client.post("/api/auth/register", json={
        "email": "admin@example.com",
        "password": "SecurePass123!",
        "full_name": "Admin User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "admin@example.com",
        "password": "SecurePass123!"
    })
    access_token = login_response.json()["access_token"]
    headers = {"Authorization": f"Bearer {access_token}"}
    
    # Create an event with no bookings
    event_data = {
        "event_code": "EVT003",
        "name": "Test Event For Delete",
        "venue": "Venue",
        "category": "concert",
        "starts_at": (utc_now() + timedelta(days=30)).isoformat(),
        "ticket_price": "50.00",
        "total_seats": 50,
    }
    create_response = await client.post("/api/events", json=event_data, headers=headers)
    event_id = create_response.json()["id"]
    
    # Delete it
    response = await client.delete(f"/api/events/{event_id}", headers=headers)
    assert response.status_code == 204


@pytest.mark.asyncio
async def test_add_seats_success(client):
    """Admin can add seats to an event; both counters rise."""
    # Register admin
    await client.post("/api/auth/register", json={
        "email": "admin@example.com",
        "password": "SecurePass123!",
        "full_name": "Admin User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "admin@example.com",
        "password": "SecurePass123!"
    })
    access_token = login_response.json()["access_token"]
    headers = {"Authorization": f"Bearer {access_token}"}

    # Create an event with 10 seats
    event_data = {
        "event_code": "EVT004",
        "name": "Add Seats Test",
        "venue": "Venue",
        "category": "concert",
        "starts_at": (utc_now() + timedelta(days=30)).isoformat(),
        "ticket_price": "50.00",
        "total_seats": 10,
    }
    create_response = await client.post("/api/events", json=event_data, headers=headers)
    event_id = create_response.json()["id"]

    # Add 20 seats
    response = await client.post(
        f"/api/events/{event_id}/add-seats",
        json={"seats": 20},
        headers=headers,
    )
    assert response.status_code == 200
    data = response.json()
    assert data["total_seats"] == 30
    assert data["seats_available"] == 30


@pytest.mark.asyncio
async def test_add_seats_sold_out_becomes_bookable(client):
    """Sold-out event becomes bookable again after add-seats."""
    # Register normal user for booking
    await client.post("/api/auth/register", json={
        "email": "booker2@example.com",
        "password": "SecurePass123!",
        "full_name": "Booker2 User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "booker2@example.com",
        "password": "SecurePass123!"
    })
    headers = {"Authorization": f"Bearer {login_response.json()['access_token']}"}

    # Register admin separately
    await client.post("/api/auth/register", json={
        "email": "admin@example.com",
        "password": "SecurePass123!",
        "full_name": "Admin User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "admin@example.com",
        "password": "SecurePass123!"
    })
    admin_headers = {"Authorization": f"Bearer {login_response.json()['access_token']}"}

    # Create a sold-out event
    event_data = {
        "event_code": "EVT005",
        "name": "Sold Out Event",
        "venue": "Venue",
        "category": "concert",
        "starts_at": (utc_now() + timedelta(days=30)).isoformat(),
        "ticket_price": "50.00",
        "total_seats": 5,
        "seats_available": 0,
    }
    create_response = await client.post("/api/events", json=event_data, headers=admin_headers)
    event_id = create_response.json()["id"]

    # Add seats
    response = await client.post(
        f"/api/events/{event_id}/add-seats",
        json={"seats": 10},
        headers=admin_headers,
    )
    assert response.status_code == 200
    data = response.json()
    assert data["total_seats"] == 15
    assert data["seats_available"] == 15

    # Now bookable again
    response = await client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": 3},
        headers=headers,
    )
    assert response.status_code == 201


@pytest.mark.asyncio
async def test_add_seats_invalid_values(client):
    """Invalid seats values → 422."""
    # Register admin (bootstrap email)
    await client.post("/api/auth/register", json={
        "email": "admin@example.com",
        "password": "SecurePass123!",
        "full_name": "Admin User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "admin@example.com",
        "password": "SecurePass123!"
    })
    access_token = login_response.json()["access_token"]
    headers = {"Authorization": f"Bearer {access_token}"}

    # Create an event
    event_data = {
        "event_code": "EVT006",
        "name": "Invalid Seats Test",
        "venue": "Venue",
        "category": "concert",
        "starts_at": (utc_now() + timedelta(days=30)).isoformat(),
        "ticket_price": "50.00",
        "total_seats": 10,
    }
    create_response = await client.post("/api/events", json=event_data, headers=headers)
    event_id = create_response.json()["id"]

    invalid_values = [0, -1, 1.5, "5", None]
    for val in invalid_values:
        response = await client.post(
            f"/api/events/{event_id}/add-seats",
            json={"seats": val},
            headers=headers,
        )
        assert response.status_code == 422, f"Expected 422 for seats={val}, got {response.status_code}"


@pytest.mark.asyncio
async def test_add_seats_no_token(client):
    """No token → 401."""
    response = await client.post(
        "/api/events/00000000-0000-0000-0000-000000000000/add-seats",
        json={"seats": 5},
    )
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_add_seats_normal_user_403(client):
    """Normal user → 403."""
    # Register normal user
    await client.post("/api/auth/register", json={
        "email": "normal@example.com",
        "password": "SecurePass123!",
        "full_name": "Normal User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "normal@example.com",
        "password": "SecurePass123!"
    })
    headers = {"Authorization": f"Bearer {login_response.json()['access_token']}"}

    response = await client.post(
        "/api/events/00000000-0000-0000-0000-000000000000/add-seats",
        json={"seats": 5},
        headers=headers,
    )
    assert response.status_code == 403


@pytest.mark.asyncio
async def test_add_seats_unknown_id(client):
    """Unknown event id → 404."""
    # Register admin (bootstrap email)
    await client.post("/api/auth/register", json={
        "email": "admin@example.com",
        "password": "SecurePass123!",
        "full_name": "Admin User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "admin@example.com",
        "password": "SecurePass123!"
    })
    headers = {"Authorization": f"Bearer {login_response.json()['access_token']}"}

    response = await client.post(
        "/api/events/00000000-0000-0000-0000-000000000000/add-seats",
        json={"seats": 5},
        headers=headers,
    )
    assert response.status_code == 404