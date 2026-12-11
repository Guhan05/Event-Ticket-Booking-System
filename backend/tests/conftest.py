"""Pytest configuration and fixtures for PostgreSQL via testcontainers."""
import os

# Set test environment variables at module level BEFORE any imports that use settings
os.environ.setdefault("JWT_SECRET", "test-secret-key-min-32-characters-long")
os.environ.setdefault("JWT_REFRESH_SECRET", "test-refresh-secret-min-32-chars-long")
os.environ.setdefault("ACCESS_TOKEN_EXPIRE_MINUTES", "15")
os.environ.setdefault("REFRESH_TOKEN_EXPIRE_DAYS", "7")
os.environ.setdefault("ADMIN_BOOTSTRAP_EMAIL", "admin@example.com")
os.environ.setdefault("CORS_ORIGINS", "http://localhost:5173")
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///:memory:")  # placeholder, overridden by testcontainers


import pytest
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.pool import NullPool
from testcontainers.postgres import PostgresContainer
from alembic.config import Config
from alembic import command
from app.models import Base
from app.main import app
from app.core.database import get_db


# Global Postgres container for session
_postgres_container = None


@pytest.fixture(scope="session")
def postgres_container():
    """Start a PostgreSQL container for the test session."""
    container = PostgresContainer("postgres:16")
    container.start()
    
    os.environ["DATABASE_URL"] = container.get_connection_url().replace("psycopg2", "asyncpg")
    
    yield container
    
    container.stop()


@pytest.fixture(scope="session")
def test_engine(postgres_container):
    """Create async engine for the test database and run migrations."""
    from sqlalchemy.ext.asyncio import create_async_engine
    from sqlalchemy.pool import NullPool
    from alembic.config import Config
    from alembic import command
    
    url = postgres_container.get_connection_url().replace("psycopg2", "asyncpg")
    os.environ["DATABASE_URL"] = url
    
    # Run migrations first
    cfg = Config("alembic.ini")
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "head")
    
    engine = create_async_engine(url, poolclass=NullPool)
    yield engine


@pytest.fixture(scope="function")
async def db_session(test_engine):
    """Create a test database session with transaction rollback."""
    from sqlalchemy.ext.asyncio import async_sessionmaker, AsyncSession
    from sqlalchemy.pool import NullPool
    
    async with test_engine.connect() as conn:
        # Start a transaction
        trans = await conn.begin()
        
        # Create a session bound to this connection
        async_session = async_sessionmaker(
            bind=conn,
            expire_on_commit=False,
            class_=AsyncSession,
            join_transaction_mode="create_savepoint",
        )
        
        async with async_session() as session:
            yield session
        
        # Rollback the transaction to clean up
        await trans.rollback()


@pytest.fixture
async def client(db_session):
    """Create test client with overridden database dependency."""
    from app.core.database import get_db
    from httpx import ASGITransport, AsyncClient

    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    from httpx import ASGITransport, AsyncClient
    
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test"
    ) as ac:
        yield ac
    
    app.dependency_overrides.clear()


@pytest.fixture
def override_settings():
    """Allow tests to override settings per-test."""
    from app.core.config import get_settings
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()