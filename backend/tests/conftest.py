"""Pytest configuration and fixtures."""
import os
import pytest
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.pool import StaticPool
from app.models import Base


def pytest_configure(config):
    """Set test environment variables before any imports."""
    test_env = {
        "DATABASE_URL": "sqlite+aiosqlite:///:memory:",
        "JWT_SECRET": "test-secret-key-min-32-characters-long",
        "JWT_REFRESH_SECRET": "test-refresh-secret-min-32-chars-long",
        "ACCESS_TOKEN_EXPIRE_MINUTES": "15",
        "REFRESH_TOKEN_EXPIRE_DAYS": "7",
        "ADMIN_BOOTSTRAP_EMAIL": "admin@example.com",
        "CORS_ORIGINS": "http://localhost:5173",
    }
    for key, value in test_env.items():
        os.environ.setdefault(key, value)


@pytest.fixture(scope="session")
def test_engine():
    """Create test engine with in-memory SQLite."""
    from sqlalchemy.ext.asyncio import create_async_engine
    from sqlalchemy.pool import StaticPool
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    return engine


@pytest.fixture(scope="session", autouse=True)
async def create_tables(test_engine):
    """Create all tables for testing."""
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    await test_engine.dispose()


@pytest.fixture
async def db_session(test_engine):
    """Create a test database session."""
    from sqlalchemy.ext.asyncio import async_sessionmaker
    async_session = async_sessionmaker(test_engine, expire_on_commit=False, class_=AsyncSession)
    async with async_session() as session:
        yield session


@pytest.fixture
async def client(db_session):
    """Create test client with overridden database dependency."""
    from app.core.database import get_db
    from app.main import app

    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    from httpx import AsyncClient
    async with AsyncClient(app=app, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


@pytest.fixture
def override_settings():
    """Allow tests to override settings per-test."""
    from app.core.config import get_settings
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()