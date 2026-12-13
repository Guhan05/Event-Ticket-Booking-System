"""Tests for POST /api/auth/change-password (written before the implementation)."""
import pytest
from httpx import AsyncClient

REGISTER = {
    "email": "changepw@example.com",
    "password": "OldPass123!",
    "full_name": "Change Password User",
}


async def _register(client: AsyncClient) -> None:
    await client.post("/api/auth/register", json=REGISTER)


async def _token(client: AsyncClient, password: str = REGISTER["password"]) -> str:
    login = await client.post(
        "/api/auth/login", json={"email": REGISTER["email"], "password": password}
    )
    assert login.status_code == 200
    return login.json()["access_token"]


@pytest.mark.asyncio
async def test_change_password_requires_a_token(client: AsyncClient):
    """No access token -> 401."""
    await _register(client)

    response = await client.post(
        "/api/auth/change-password",
        json={"current_password": "OldPass123!", "new_password": "NewPass456!"},
    )

    assert response.status_code == 401


@pytest.mark.asyncio
async def test_change_password_with_invalid_token(client: AsyncClient):
    """A tampered token -> 401."""
    await _register(client)

    response = await client.post(
        "/api/auth/change-password",
        json={"current_password": "OldPass123!", "new_password": "NewPass456!"},
        headers={"Authorization": "Bearer not-a-real-token"},
    )

    assert response.status_code == 401


@pytest.mark.asyncio
async def test_change_password_rejects_wrong_current_password(client: AsyncClient):
    """Wrong current password -> 401 and the password is left unchanged."""
    await _register(client)
    headers = {"Authorization": f"Bearer {await _token(client)}"}

    response = await client.post(
        "/api/auth/change-password",
        json={"current_password": "WrongPass999!", "new_password": "NewPass456!"},
        headers=headers,
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_CREDENTIALS"

    # The old password still works
    login = await client.post(
        "/api/auth/login",
        json={"email": REGISTER["email"], "password": REGISTER["password"]},
    )
    assert login.status_code == 200


@pytest.mark.asyncio
async def test_change_password_success(client: AsyncClient):
    """A valid request returns the user and swaps the password."""
    await _register(client)
    headers = {"Authorization": f"Bearer {await _token(client)}"}

    response = await client.post(
        "/api/auth/change-password",
        json={"current_password": "OldPass123!", "new_password": "NewPass456!"},
        headers=headers,
    )

    assert response.status_code == 200
    data = response.json()
    assert data["email"] == REGISTER["email"]
    assert "hashed_password" not in data
    assert "password" not in data

    # The new password works, the old one does not
    assert (
        await client.post(
            "/api/auth/login",
            json={"email": REGISTER["email"], "password": "NewPass456!"},
        )
    ).status_code == 200
    assert (
        await client.post(
            "/api/auth/login",
            json={"email": REGISTER["email"], "password": "OldPass123!"},
        )
    ).status_code == 401


@pytest.mark.asyncio
async def test_change_password_rejects_weak_new_password(client: AsyncClient):
    """The new password must satisfy the same policy as registration."""
    await _register(client)
    headers = {"Authorization": f"Bearer {await _token(client)}"}

    for weak in ["short", "alllowercase1!", "NOLOWERCASE1!", "NoDigits!!!", "NoSpecial123"]:
        response = await client.post(
            "/api/auth/change-password",
            json={"current_password": "OldPass123!", "new_password": weak},
            headers=headers,
        )
        assert response.status_code == 422, f"expected 422 for {weak!r}"
        assert response.json()["error"]["code"] == "VALIDATION_ERROR"

    # Nothing changed
    login = await client.post(
        "/api/auth/login",
        json={"email": REGISTER["email"], "password": "OldPass123!"},
    )
    assert login.status_code == 200


@pytest.mark.asyncio
async def test_change_password_rejects_reused_password(client: AsyncClient):
    """Re-using the current password is rejected."""
    await _register(client)
    headers = {"Authorization": f"Bearer {await _token(client)}"}

    response = await client.post(
        "/api/auth/change-password",
        json={"current_password": "OldPass123!", "new_password": "OldPass123!"},
        headers=headers,
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.asyncio
async def test_change_password_requires_both_fields(client: AsyncClient):
    """Both current_password and new_password are mandatory."""
    await _register(client)
    headers = {"Authorization": f"Bearer {await _token(client)}"}

    for payload in [{}, {"current_password": "OldPass123!"}, {"new_password": "NewPass456!"}]:
        response = await client.post(
            "/api/auth/change-password", json=payload, headers=headers
        )
        assert response.status_code == 422, f"expected 422 for {payload}"


@pytest.mark.asyncio
async def test_change_password_works_for_admin_role(client: AsyncClient):
    """Admins change their own password through the same endpoint."""
    from app.core.config import get_settings

    admin_email = get_settings().ADMIN_BOOTSTRAP_EMAIL
    await client.post(
        "/api/auth/register",
        json={
            "email": admin_email,
            "password": "AdminOld123!",
            "full_name": "Admin",
        },
    )
    login = await client.post(
        "/api/auth/login", json={"email": admin_email, "password": "AdminOld123!"}
    )
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    response = await client.post(
        "/api/auth/change-password",
        json={"current_password": "AdminOld123!", "new_password": "AdminNew456!"},
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json()["role"] == "admin"