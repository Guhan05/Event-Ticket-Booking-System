"""Pytest configuration and fixtures."""
import os
import pytest
from unittest.mock import patch


def pytest_configure(config):
    """Set test environment variables before any imports."""
    test_env = {
        "DATABASE_URL": "postgresql+asyncpg://postgres:postgres@localhost:5432/test_eventbooker",
        "JWT_SECRET": "test-secret-key-min-32-characters-long",
        "JWT_REFRESH_SECRET": "test-refresh-secret-min-32-chars-long",
        "ACCESS_TOKEN_EXPIRE_MINUTES": "15",
        "REFRESH_TOKEN_EXPIRE_DAYS": "7",
        "ADMIN_BOOTSTRAP_EMAIL": "admin@example.com",
        "CORS_ORIGINS": "http://localhost:5173",
    }
    for key, value in test_env.items():
        os.environ.setdefault(key, value)


@pytest.fixture
def override_settings():
    """Allow tests to override settings per-test."""
    from app.core.config import get_settings
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()