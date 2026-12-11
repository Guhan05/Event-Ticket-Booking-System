"""Stage 1: Failing tests for user authentication."""
import pytest
from httpx import AsyncClient
from jose import jwt
from datetime import datetime, timedelta, timezone
from app.core.config import get_settings
from app.core.security import create_access_token, create_refresh_token, decode_token


@pytest.mark.asyncio
async def test_register_success(client: AsyncClient):
    """POST /auth/register should return 201 with user data."""
    response = await client.post("/api/auth/register", json={
        "email": "newuser@example.com",
        "password": "SecurePass123!",
        "full_name": "New User"
    })
    assert response.status_code == 201
    data = response.json()
    assert data["email"] == "newuser@example.com"
    assert data["full_name"] == "New User"
    assert "id" in data
    assert "role" in data
    assert data["role"] == "user"


@pytest.mark.asyncio
async def test_register_duplicate_email(client: AsyncClient):
    """POST /auth/register with duplicate email should return 409."""
    # First registration
    await client.post("/api/auth/register", json={
        "email": "dup@example.com",
        "password": "SecurePass123!",
        "full_name": "First User"
    })
    # Second registration with same email
    response = await client.post("/api/auth/register", json={
        "email": "dup@example.com",
        "password": "SecurePass123!",
        "full_name": "Second User"
    })
    assert response.status_code == 409
    data = response.json()
    assert data["error"]["code"] == "EMAIL_EXISTS"
    assert data["error"]["message"] == "Email already registered"


@pytest.mark.asyncio
async def test_register_invalid_email(client: AsyncClient):
    """POST /auth/register with invalid email should return 422."""
    response = await client.post("/api/auth/register", json={
        "email": "not-an-email",
        "password": "SecurePass123!",
        "full_name": "User"
    })
    assert response.status_code == 422
    data = response.json()
    assert data["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.asyncio
async def test_register_weak_password(client: AsyncClient):
    """POST /auth/register with weak password should return 422."""
    response = await client.post("/api/auth/register", json={
        "email": "weak@example.com",
        "password": "123",
        "full_name": "User"
    })
    assert response.status_code == 422
    data = response.json()
    assert data["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.asyncio
async def test_login_success(client: AsyncClient):
    """POST /auth/login should return 200 with access token."""
    # Register first
    await client.post("/api/auth/register", json={
        "email": "login@example.com",
        "password": "SecurePass123!",
        "full_name": "Login User"
    })
    # Login
    response = await client.post("/api/auth/login", json={
        "email": "login@example.com",
        "password": "SecurePass123!"
    })
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert "expires_in" in data


@pytest.mark.asyncio
async def test_login_wrong_password(client: AsyncClient):
    """POST /auth/login with wrong password should return 401."""
    await client.post("/api/auth/register", json={
        "email": "wrongpass@example.com",
        "password": "SecurePass123!",
        "full_name": "User"
    })
    response = await client.post("/api/auth/login", json={
        "email": "wrongpass@example.com",
        "password": "WrongPassword123!"
    })
    assert response.status_code == 401
    data = response.json()
    assert data["error"]["code"] == "INVALID_CREDENTIALS"
    assert data["error"]["message"] == "Invalid credentials"


@pytest.mark.asyncio
async def test_login_nonexistent_user(client: AsyncClient):
    """POST /auth/login for nonexistent user should return 401 (no enumeration)."""
    response = await client.post("/api/auth/login", json={
        "email": "nonexistent@example.com",
        "password": "SecurePass123!"
    })
    assert response.status_code == 401
    data = response.json()
    assert data["error"]["code"] == "INVALID_CREDENTIALS"
    assert data["error"]["message"] == "Invalid credentials"


# ===== Part 0: Additional auth tests =====

@pytest.mark.asyncio
async def test_admin_bootstrap(client: AsyncClient):
    """User registering with ADMIN_BOOTSTRAP_EMAIL gets admin role."""
    from app.core.config import get_settings
    settings = get_settings()
    admin_email = settings.ADMIN_BOOTSTRAP_EMAIL
    
    response = await client.post("/api/auth/register", json={
        "email": admin_email,
        "password": "SecurePass123!",
        "full_name": "Admin User"
    })
    assert response.status_code == 201
    data = response.json()
    assert data["role"] == "admin"


@pytest.mark.asyncio
async def test_register_role_cannot_be_set_by_user(client: AsyncClient):
    """User cannot set their own role via register request."""
    response = await client.post("/api/auth/register", json={
        "email": "hacker@example.com",
        "password": "SecurePass123!",
        "full_name": "Hacker",
        "role": "admin"  # Should be ignored
    })
    assert response.status_code == 201
    data = response.json()
    assert data["role"] == "user"  # Default role, not admin


@pytest.mark.asyncio
async def test_get_me_with_valid_token(client: AsyncClient):
    """GET /auth/me with valid access token returns user info."""
    # Register and login
    await client.post("/api/auth/register", json={
        "email": "me@example.com",
        "password": "SecurePass123!",
        "full_name": "Me User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "me@example.com",
        "password": "SecurePass123!"
    })
    access_token = login_response.json()["access_token"]
    
    # Use token to access /me
    response = await client.get("/api/auth/me", headers={
        "Authorization": f"Bearer {access_token}"
    })
    assert response.status_code == 200
    data = response.json()
    assert data["email"] == "me@example.com"
    assert data["full_name"] == "Me User"
    assert data["role"] == "user"


@pytest.mark.asyncio
async def test_get_me_without_token(client: AsyncClient):
    """GET /auth/me without token returns 401."""
    response = await client.get("/api/auth/me")
    assert response.status_code == 401
    data = response.json()
    assert data["error"]["code"] == "UNAUTHORIZED"


@pytest.mark.asyncio
async def test_get_me_with_invalid_token(client: AsyncClient):
    """GET /auth/me with tampered token returns 401 with TOKEN_INVALID."""
    response = await client.get("/api/auth/me", headers={
        "Authorization": "Bearer invalid.token.here"
    })
    assert response.status_code == 401
    data = response.json()
    assert data["error"]["code"] == "TOKEN_INVALID"


@pytest.mark.asyncio
async def test_get_me_with_expired_token(client: AsyncClient):
    """GET /auth/me with expired token returns 401 with TOKEN_EXPIRED."""
    settings = get_settings()
    expired_token = create_access_token(
        subject="user-123",
        email="expired@example.com",
        role="user",
        expires_delta=timedelta(seconds=-10)  # Already expired
    )
    # Wait a bit to ensure it's expired
    import asyncio
    await asyncio.sleep(0.1)
    
    response = await client.get("/api/auth/me", headers={
        "Authorization": f"Bearer {expired_token}"
    })
    assert response.status_code == 401
    data = response.json()
    assert data["error"]["code"] == "TOKEN_EXPIRED"


@pytest.mark.asyncio
async def test_get_me_with_refresh_token_as_access(client: AsyncClient):
    """GET /auth/me with refresh token used as access token returns 401 with REFRESH_TOKEN_AS_ACCESS."""
    settings = get_settings()
    refresh_token = create_refresh_token(
        subject="user-123",
        email="refresh@example.com",
        role="user"
    )
    
    response = await client.get("/api/auth/me", headers={
        "Authorization": f"Bearer {refresh_token}"
    })
    assert response.status_code == 401
    data = response.json()
    assert data["error"]["code"] == "REFRESH_TOKEN_AS_ACCESS"


@pytest.mark.asyncio
async def test_admin_endpoint_with_user_token(client: AsyncClient):
    """Admin endpoint returns 403 with ADMIN_REQUIRED for regular user."""
    # Register and login as regular user
    await client.post("/api/auth/register", json={
        "email": "regular@example.com",
        "password": "SecurePass123!",
        "full_name": "Regular User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": "regular@example.com",
        "password": "SecurePass123!"
    })
    access_token = login_response.json()["access_token"]
    
    # Try to access admin endpoint
    response = await client.get("/api/auth/admin-only", headers={
        "Authorization": f"Bearer {access_token}"
    })
    assert response.status_code == 403
    data = response.json()
    assert data["error"]["code"] == "ADMIN_REQUIRED"


@pytest.mark.asyncio
async def test_admin_endpoint_with_admin_token(client: AsyncClient):
    """Admin endpoint returns 200 for admin user."""
    from app.core.config import get_settings
    settings = get_settings()
    admin_email = settings.ADMIN_BOOTSTRAP_EMAIL
    
    # Register as admin
    await client.post("/api/auth/register", json={
        "email": admin_email,
        "password": "SecurePass123!",
        "full_name": "Admin User"
    })
    login_response = await client.post("/api/auth/login", json={
        "email": admin_email,
        "password": "SecurePass123!"
    })
    access_token = login_response.json()["access_token"]
    
    # Try to access admin endpoint
    response = await client.get("/api/auth/admin-only", headers={
        "Authorization": f"Bearer {access_token}"
    })
    assert response.status_code == 200
    data = response.json()
    assert data["role"] == "admin"