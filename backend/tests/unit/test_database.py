"""Tests for engine creation options, including SSL handling for hosted Postgres."""
import pytest

from app.core.database import build_engine_options


class TestBuildEngineOptions:
    def test_plain_url_has_no_connect_args(self):
        url, connect_args = build_engine_options(
            "postgresql+asyncpg://user:pass@localhost:5432/eventbooker"
        )
        assert url == "postgresql+asyncpg://user:pass@localhost:5432/eventbooker"
        assert connect_args == {}

    def test_sslmode_require_enables_ssl_and_is_stripped_from_the_url(self):
        url, connect_args = build_engine_options(
            "postgresql+asyncpg://user:pass@ep-x.aws.neon.tech/db?sslmode=require"
        )
        assert connect_args == {"ssl": "require"}
        # asyncpg rejects unknown query parameters, so they must be removed.
        assert "sslmode" not in url
        assert url.startswith("postgresql+asyncpg://user:pass@ep-x.aws.neon.tech/db")

    def test_sslmode_verify_full_is_mapped_to_require(self):
        _, connect_args = build_engine_options(
            "postgresql+asyncpg://user:pass@host/db?sslmode=verify-full"
        )
        assert connect_args == {"ssl": "require"}

    def test_ssl_disable_is_left_alone(self):
        _, connect_args = build_engine_options(
            "postgresql+asyncpg://user:pass@host/db?sslmode=disable"
        )
        assert connect_args == {}

    def test_unrelated_query_params_are_preserved(self):
        url, _ = build_engine_options(
            "postgresql+asyncpg://user:pass@host/db?application_name=eventbooker&sslmode=require"
        )
        assert "application_name=eventbooker" in url
        assert "sslmode" not in url

    def test_sync_urls_are_supported(self):
        # alembic can be pointed at a sync driver URL as well
        url, connect_args = build_engine_options(
            "postgresql://user:pass@host/db?sslmode=require"
        )
        assert connect_args == {"ssl": "require"}
        assert "sslmode" not in url

    def test_channel_binding_parameter_is_stripped(self):
        """Neon appends channel_binding=require, which asyncpg does not accept."""
        url, connect_args = build_engine_options(
            "postgresql+asyncpg://u:p@ep-x.region.aws.neon.tech/neondb"
            "?sslmode=require&channel_binding=require"
        )
        assert connect_args == {"ssl": "require"}
        assert "channel_binding" not in url
        assert url.endswith("/neondb")

    def test_neon_pooler_url_keeps_only_usable_parameters(self):
        url, connect_args = build_engine_options(
            "postgresql+asyncpg://u:p@ep-x-pooler.region.aws.neon.tech/neondb"
            "?sslmode=require&channel_binding=require&application_name=app"
        )
        assert connect_args == {"ssl": "require"}
        assert "application_name=app" in url
        assert "sslmode" not in url
        assert "channel_binding" not in url


@pytest.mark.parametrize(
    "raw",
    [
        "postgresql+asyncpg://u:p@localhost:5432/db",
        "postgresql+asyncpg://u:p@localhost:5432/db?sslmode=disable",
    ],
)
def test_optional_ssl_urls_do_not_force_ssl(raw):
    _, connect_args = build_engine_options(raw)
    assert connect_args == {}