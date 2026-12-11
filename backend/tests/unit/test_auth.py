"""Stage 1: Failing tests for user authentication."""
import pytest
from httpx import AsyncClient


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
    assert response.json()["error_code"] == "EMAIL_EXISTS"


@pytest.mark.asyncio
async def test_register_invalid_email(client: AsyncClient):
    """POST /auth/register with invalid email should return 422."""
    response = await client.post("/api/auth/register", json={
        "email": "not-an-email",
        "password": "SecurePass123!",
        "full_name": "User"
    })
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_register_weak_password(client: AsyncClient):
    """POST /auth/register with weak password should return 422."""
    response = await client.post("/api/auth/register", json={
        "email": "weak@example.com",
        "password": "123",
        "full_name": "User"
    })
    assert response.status_code == 422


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
    # The error_code is in the headers, not the JSON body
    assert "error_code" in response.headers


@pytest.mark.asyncio
async def test_login_nonexistent_user(client: AsyncClient):
    """POST /auth/login for nonexistent user should return 401 (no enumeration)."""
    response = await client.post("/api/auth/login", json={
        "email": "nonexistent@example.com",
        "password": "SecurePass123!"
    })
    assert response.status_code == 401
    assert "error_code" in response.headers