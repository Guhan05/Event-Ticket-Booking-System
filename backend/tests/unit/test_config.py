"""Stage 0: Failing tests for configuration, database, JWT, and Argon2."""
import pytest
from app.core.config import get_settings, Settings
from app.core.database import engine


def test_config_loads_from_env(override_settings):
    """Settings should parse .env correctly."""
    from app.core.config import get_settings

    settings = get_settings()

    assert settings.DATABASE_URL == "postgresql+asyncpg://postgres:postgres@localhost:5432/test_eventbooker"
    assert settings.JWT_SECRET == "test-secret-key-min-32-characters-long"
    assert settings.JWT_REFRESH_SECRET == "test-refresh-secret-min-32-chars-long"
    assert settings.ACCESS_TOKEN_EXPIRE_MINUTES == 15
    assert settings.REFRESH_TOKEN_EXPIRE_DAYS == 7
    assert settings.ADMIN_BOOTSTRAP_EMAIL == "admin@example.com"
    assert settings.cors_origins_list == ["http://localhost:5173"]


def test_database_engine_created():
    """Async engine should be created with correct URL."""
    from app.core.config import get_settings

    settings = get_settings()
    assert engine.url.render_as_string(hide_password=False) == settings.DATABASE_URL


def test_jwt_encode_decode():
    """JWT round-trip should preserve claims."""
    from app.core.security import create_access_token, decode_token

    token = create_access_token(subject="user-123", email="test@example.com", role="user")
    payload = decode_token(token)

    assert payload["sub"] == "user-123"
    assert payload["email"] == "test@example.com"
    assert payload["role"] == "user"
    assert payload["type"] == "access"
    assert "exp" in payload
    assert "iat" in payload
    assert "jti" in payload


def test_argon2_hash_verify():
    """Argon2id hash and verify should work."""
    from app.core.security import hash_password, verify_password

    password = "SecurePass123!"
    hashed = hash_password(password)

    assert hashed != password
    assert verify_password(password, hashed) is True
    assert verify_password("wrong", hashed) is False