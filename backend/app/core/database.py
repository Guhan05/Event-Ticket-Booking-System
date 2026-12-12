"""Database engine and session factory."""
from collections.abc import AsyncGenerator
from typing import Tuple, Dict
from urllib.parse import urlparse, parse_qsl, urlencode, urlunparse

from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from app.core.config import get_settings

settings = get_settings()

# SSL modes that require an encrypted connection. Managed PostgreSQL providers
# (Neon, Supabase, RDS, ...) hand out URLs such as
# postgresql://user:pass@host/db?sslmode=require
_SSL_REQUIRE_MODES = {"require", "verify-ca", "verify-full"}

# libpq-only parameters that asyncpg rejects: SCRAM channel binding is always
# used when the server supports it, so no explicit option is needed.
_UNSUPPORTED_PARAMS = {"sslmode", "channel_binding"}


def build_engine_options(url: str) -> Tuple[str, Dict[str, str]]:
    """Return a driver-ready URL plus asyncpg connect arguments.

    asyncpg does not accept ``sslmode`` (or Neon's ``channel_binding``) as URL
    query parameters, so ``sslmode`` is translated into
    ``connect_args={'ssl': 'require'}`` and both are removed from the URL. Any
    other query parameters are preserved.
    """
    parsed = urlparse(url)
    query = parse_qsl(parsed.query, keep_blank_values=True)
    ssl_mode = None
    remaining = []
    for key, value in query:
        if key == "sslmode":
            ssl_mode = value
        elif key in _UNSUPPORTED_PARAMS:
            continue
        else:
            remaining.append((key, value))

    clean_url = urlunparse(parsed._replace(query=urlencode(remaining)))

    connect_args: Dict[str, str] = {}
    if ssl_mode in _SSL_REQUIRE_MODES:
        connect_args["ssl"] = "require"

    return clean_url, connect_args


_url, _connect_args = build_engine_options(settings.DATABASE_URL)

engine = create_async_engine(_url, echo=False, connect_args=_connect_args)
async_session_maker = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Request-scoped session with transaction."""
    async with async_session_maker() as session:
        async with session.begin():
            yield session