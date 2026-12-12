"""Concurrency tests for booking (real committed data, separate engine)."""
import asyncio
import os
import uuid

import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy import text

from app.models import Base
from app.main import app
from app.core.database import get_db


@pytest_asyncio.fixture(scope="function")
async def concurrency_client():
    """Client with a separate engine that commits real data to PostgreSQL.
    Each HTTP request gets its own database session for true concurrency."""
    db_url = os.environ.get("DATABASE_URL")
    if not db_url or "sqlite" in db_url:
        pytest.skip("Concurrency test requires PostgreSQL")
    if "eventbooker" in db_url:
        db_url = db_url.replace("/eventbooker", "/postgres")

    engine = create_async_engine(db_url, echo=False)

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with session_maker() as setup_session:
        # Clean up any previous run data (respect FK constraints)
        await setup_session.execute(
            text("DELETE FROM booking_history WHERE booking_id IN (SELECT id FROM bookings WHERE event_id IN (SELECT id FROM events WHERE event_code = 'CONC001'))")
        )
        await setup_session.execute(
            text("DELETE FROM bookings WHERE event_id IN (SELECT id FROM events WHERE event_code = 'CONC001')")
        )
        await setup_session.execute(
            text("DELETE FROM events WHERE event_code = 'CONC001'")
        )
        await setup_session.execute(
            text("DELETE FROM users WHERE email = 'admin_conc@example.com'")
        )
        await setup_session.commit()

        # Create admin user
        from app.models.user import User, UserRole
        from app.core.security import hash_password
        admin = User(
            email="admin_conc@example.com",
            hashed_password=hash_password("SecurePass123!"),
            full_name="Admin Conc",
            role=UserRole.ADMIN,
        )
        setup_session.add(admin)
        await setup_session.flush()
        await setup_session.refresh(admin)
        await setup_session.commit()

        # Create event with 10 seats
        from app.models.event import Event
        from app.core.datetime import utc_now
        from datetime import timedelta
        from decimal import Decimal
        event = Event(
            event_code="CONC001",
            name="Concurrency Test",
            venue="Venue",
            category="concert",
            starts_at=utc_now() + timedelta(days=30),
            ticket_price=Decimal("10.00"),
            total_seats=10,
            seats_available=10,
            created_by=admin.id,
        )
        setup_session.add(event)
        await setup_session.flush()
        await setup_session.refresh(event)
        await setup_session.commit()

        # Login to get token
        async def override_get_db():
            """Each request gets its own session for true concurrency."""
            async with session_maker() as new_session:
                yield new_session
                await new_session.commit()

        app.dependency_overrides[get_db] = override_get_db
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as ac:
            login_response = await ac.post("/api/auth/login", json={
                "email": "admin_conc@example.com",
                "password": "SecurePass123!",
            })
            token = login_response.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}

            yield ac, event.id, headers, session_maker

        app.dependency_overrides.clear()

    await engine.dispose()


@pytest.mark.asyncio
async def test_concurrent_bookings(concurrency_client):
    """20 simultaneous bookings of 1 ticket on 10-seat event: 10x201, 10x409, seats=0."""
    ac, event_id, headers, session_maker = concurrency_client

    async def book_one():
        return await ac.post(
            f"/api/events/{event_id}/book",
            json={"tickets": 1},
            headers=headers,
        )

    results = await asyncio.gather(*[book_one() for _ in range(20)], return_exceptions=True)

    statuses = [r.status_code if not isinstance(r, Exception) else "EXC" for r in results]
    count_201 = statuses.count(201)
    count_409 = statuses.count(409)

    assert count_201 == 10, f"Expected 10x201, got {count_201}: {statuses}"
    assert count_409 == 10, f"Expected 10x409, got {count_409}: {statuses}"

    # Verify seats_available ends at 0
    async with session_maker() as session:
        from app.models.event import Event
        result = await session.execute(
            text("SELECT seats_available FROM events WHERE id = :eid"),
            {"eid": str(event_id)},
        )
        seats = result.scalar()
        assert seats == 0, f"Expected seats_available=0, got {seats}"

        # Verify sum of confirmed tickets = 10
        result = await session.execute(
            text("SELECT COALESCE(SUM(tickets), 0) FROM bookings WHERE status = 'confirmed' AND event_id = :eid"),
            {"eid": str(event_id)},
        )
        total_tickets = result.scalar()
        assert total_tickets == 10, f"Expected 10 confirmed tickets, got {total_tickets}"
