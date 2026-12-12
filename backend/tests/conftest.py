import os

os.environ.setdefault("JWT_SECRET", "test-secret-key-min-32-characters-long")
os.environ.setdefault("JWT_REFRESH_SECRET", "test-refresh-secret-min-32-chars-long")
os.environ.setdefault("ACCESS_TOKEN_EXPIRE_MINUTES", "15")
os.environ.setdefault("REFRESH_TOKEN_EXPIRE_DAYS", "7")
os.environ.setdefault("ADMIN_BOOTSTRAP_EMAIL", "admin@example.com")
os.environ.setdefault("CORS_ORIGINS", "http://localhost:5173")
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///./test_booking.db")

import pytest
import os as _os
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.pool import NullPool

# Remove any leftover test database
_db_path = _os.path.join(_os.path.dirname(__file__), "..", "test_booking.db")
if _os.path.exists(_db_path):
    _os.remove(_db_path)

# Session-scoped engine (file-based)
from app.models import Base

engine = create_async_engine(os.environ.get("DATABASE_URL"), poolclass=NullPool)
async_session_maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


@pytest.fixture(scope="function")
async def db_session():
    """Function-scoped database session with tables created on the connection."""
    async with engine.begin() as conn:
        # Create all tables on this connection
        await conn.run_sync(Base.metadata.create_all)

        async_session = async_sessionmaker(
            bind=conn,
            expire_on_commit=False,
            class_=AsyncSession,
        )
        async with async_session() as session:
            trans = await session.begin()
            yield session
            await trans.rollback()


@pytest.fixture(scope="function")
async def client(db_session):
    """HTTP test client with overridden database dependency."""
    from app.main import app
    from app.core.database import get_db
    from httpx import ASGITransport, AsyncClient

    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


@pytest.fixture
async def override_settings():
    """Allow tests to override settings per-test."""
    from app.core.config import get_settings
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()