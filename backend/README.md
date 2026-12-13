# Event Ticket Booking Backend

FastAPI backend for the Incubyte Event Ticket Booking System.

## Stack

- Python 3.11, FastAPI, SQLAlchemy 2 (async), Alembic, Pydantic v2
- PostgreSQL 16 via asyncpg
- JWT (python-jose, HS256) + Argon2id password hashing (argon2-cffi)
- Pytest + pytest-asyncio + Testcontainers for tests

## Layout

```
app/
  api/v1/        routes: auth, events, bookings, health
  core/          config, database, security, clock, exceptions, handlers
  models/        SQLAlchemy models (User, Event, Booking, BookingHistory, RefreshToken)
  repositories/  data access (user, event, booking)
  schemas/       Pydantic request/response models
  services/      business rules (auth, event, booking)
  main.py        application factory and router registration
alembic/         migrations
tests/           unit + integration tests
```

## Endpoints

| Method | Path | Auth | Notes |
| ------ | ---- | ---- | ----- |
| `GET` | `/health` | - | health probe |
| `POST` | `/api/auth/register` | - | creates a user; `ADMIN_BOOTSTRAP_EMAIL` becomes admin |
| `POST` | `/api/auth/login` | - | access + refresh tokens |
| `GET` | `/api/auth/me` | Bearer | profile |
| `POST` | `/api/auth/change-password` | Bearer | change own password (requires the current one) |
| `GET` | `/api/auth/admin-only` | Admin | admin probe |
| `POST` | `/api/events` | Admin | create |
| `GET` | `/api/events` | Bearer | upcoming, paginated, sortable |
| `GET` | `/api/events/search` | Bearer | filters + sort |
| `GET` | `/api/events/{id}` | Bearer | single event |
| `PUT` | `/api/events/{id}` | Admin | update |
| `DELETE` | `/api/events/{id}` | Admin | 204, 409 when bookings exist |
| `POST` | `/api/events/{id}/book` | Bearer | atomic inventory decrement |
| `POST` | `/api/events/{id}/add-seats` | Admin | increase capacity |
| `GET` | `/api/bookings/me` | Bearer | user bookings, newest first |
| `POST` | `/api/bookings/{id}/cancel` | Bearer (owner) | restores seats |

Errors use a common envelope: `{"error": {"code": ..., "message": ..., "details": ...}}`
with codes such as `NOT_FOUND`, `FORBIDDEN`, `UNAUTHORIZED`,
`EVENT_ALREADY_STARTED`, `INSUFFICIENT_INVENTORY`,
`BOOKING_ALREADY_CANCELLED`, `EVENT_CODE_EXISTS`, `EMAIL_EXISTS`,
`TOTAL_SEATS_BELOW_BOOKED`, `EVENT_HAS_BOOKINGS`, `VALIDATION_ERROR`.

## Development

```bash
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Interactive API docs: http://localhost:8000/docs

## Tests

```bash
pytest -q                 # full suite (starts a PostgreSQL 16 container)
pytest -q tests/unit      # unit tests only
```

The integration tests run Alembic migrations against a throwaway container and
exercise the HTTP API with `httpx.ASGITransport`, including a concurrency test
that fires parallel booking requests to prove seats cannot be oversold.

## Deployment notes

- The Docker image runs `alembic upgrade head && uvicorn app.main:app` on
  start-up, so migrations run automatically on every deploy.
- Managed PostgreSQL connection strings may carry `?sslmode=require`;
  `app/core/database.build_engine_options()` converts that into an asyncpg SSL
  connect argument (tested in `tests/unit/test_database.py`).
- `CORS_ORIGINS` is a comma-separated list read at start-up; it must contain the
  deployed frontend origin exactly (scheme + host + port).