"""JWT and password hashing utilities."""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from jose import jwt, JWTError
from argon2 import PasswordHasher
from app.core.config import get_settings
from app.core.exceptions import TokenExpiredError, TokenInvalidError, RefreshTokenUsedError

settings = get_settings()

ph = PasswordHasher(
    time_cost=3,
    memory_cost=65536,
    parallelism=4,
    hash_len=32,
    salt_len=16,
)


def hash_password(password: str) -> str:
    return ph.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    try:
        return ph.verify(hashed, password)
    except Exception:
        return False


def now_utc() -> datetime:
    """Return current UTC datetime."""
    return datetime.now(timezone.utc)


def create_access_token(
    subject: str,
    email: str,
    role: str,
    expires_delta: Optional[timedelta] = None,
) -> str:
    now = now_utc()
    expire = now + (expires_delta or timedelta(minutes=get_settings().ACCESS_TOKEN_EXPIRE_MINUTES))
    payload = {
        "sub": subject,
        "email": email,
        "role": role,
        "type": "access",
        "exp": expire,
        "iat": now,
        "jti": secrets.token_urlsafe(16),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm="HS256")


def create_refresh_token(
    subject: str,
    email: str,
    role: str,
    expires_delta: Optional[timedelta] = None,
) -> str:
    now = now_utc()
    expire = now + (expires_delta or timedelta(days=get_settings().REFRESH_TOKEN_EXPIRE_DAYS))
    payload = {
        "sub": subject,
        "email": email,
        "role": role,
        "type": "refresh",
        "exp": expire,
        "iat": now,
        "jti": secrets.token_urlsafe(16),
    }
    return jwt.encode(payload, settings.JWT_REFRESH_SECRET, algorithm="HS256")


def decode_token(token: str, token_type: str = "access") -> dict:
    secret = settings.JWT_SECRET if token_type == "access" else settings.JWT_REFRESH_SECRET
    try:
        payload = jwt.decode(token, secret, algorithms=["HS256"])
        if payload.get("type") != token_type:
            if token_type == "access" and payload.get("type") == "refresh":
                raise RefreshTokenUsedError()
            raise TokenInvalidError()
        return payload
    except jwt.ExpiredSignatureError:
        raise TokenExpiredError()
    except JWTError as e:
        # If decoding with access secret fails, check if it's a refresh token
        if token_type == "access":
            try:
                payload = jwt.decode(token, settings.JWT_REFRESH_SECRET, algorithms=["HS256"])
                if payload.get("type") == "refresh":
                    raise RefreshTokenUsedError()
            except JWTError:
                pass
        raise TokenInvalidError()