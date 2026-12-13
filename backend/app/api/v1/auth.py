"""Auth routes."""
from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.schemas.user import UserCreate, UserLogin, PasswordChange, UserOut, TokenPair
from app.services.auth_service import AuthService
from app.repositories.user_repo import UserRepository
from app.api.deps import get_current_user, require_admin

router = APIRouter()


def get_auth_service(db: AsyncSession = Depends(get_db)) -> AuthService:
    return AuthService(UserRepository(db))


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def register(user_data: UserCreate, service: AuthService = Depends(get_auth_service)):
    user = await service.register(user_data)
    return user


@router.post("/login", response_model=None)
async def login(
    credentials: UserLogin,
    response: Response,
    service: AuthService = Depends(get_auth_service)
):
    tokens = await service.login(credentials)
    # Set refresh token as HttpOnly cookie (optional extension)
    response.set_cookie(
        key="refresh_token",
        value=tokens.refresh_token,
        httponly=True,
        secure=True,
        samesite="strict",
        max_age=60 * 60 * 24 * 7,  # 7 days
    )
    return {"access_token": tokens.access_token, "token_type": "bearer", "expires_in": 900}


@router.get("/me", response_model=UserOut)
async def get_current_user_info(current_user = Depends(get_current_user)):
    """Get current user profile."""
    return current_user


@router.post("/change-password", response_model=UserOut)
async def change_password(
    passwords: PasswordChange,
    service: AuthService = Depends(get_auth_service),
    current_user = Depends(get_current_user),
):
    """Change the password of the authenticated user.

    Requires the current password, so a stolen access token alone is not
    enough to take over an account. The new password must be different from
    the current one and satisfy the same strength policy as registration.
    """
    return await service.change_password(current_user.id, passwords)


@router.get("/admin-only", response_model=UserOut)
async def admin_only_endpoint(current_user = Depends(require_admin)):
    """Admin-only test endpoint."""
    return current_user