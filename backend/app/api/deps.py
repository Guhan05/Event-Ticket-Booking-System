"""FastAPI dependencies for authentication and authorization."""
from typing import Annotated
from fastapi import Depends, HTTPException, status, Header
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from jose import jwt, JWTError
from app.core.database import get_db
from app.core.config import get_settings
from app.core.security import decode_token
from app.core.clock import get_clock
from app.core.exceptions import (
    UnauthorizedError, ForbiddenError, AdminRequiredError,
    TokenExpiredError, TokenInvalidError, RefreshTokenUsedError
)
from app.models.user import User
from sqlalchemy.ext.asyncio import AsyncSession


async def get_current_user(
    authorization: Annotated[str | None, Header()] = None,
    db: AsyncSession = Depends(get_db),
) -> User:
    """Get the current authenticated user from the access token."""
    if not authorization or not authorization.startswith("Bearer "):
        raise UnauthorizedError()
    
    token = authorization[7:]  # Remove "Bearer "
    
    try:
        payload = decode_token(token, token_type="access")
    except TokenExpiredError:
        raise TokenExpiredError()
    except RefreshTokenUsedError:
        raise RefreshTokenUsedError()
    except Exception:
        raise TokenInvalidError()
    
    user_id = payload.get("sub")
    if not user_id:
        raise UnauthorizedError()
    
    from app.repositories.user_repo import UserRepository
    user_repo = UserRepository(db)
    user = await user_repo.get_by_id(user_id)
    
    if not user:
        raise UnauthorizedError()
    if not user.is_active:
        raise UnauthorizedError()
    
    return user


async def require_admin(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Require the current user to have admin role."""
    if current_user.role.value != "admin":
        raise AdminRequiredError()
    return current_user


