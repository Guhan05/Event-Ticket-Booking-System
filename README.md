# Event Ticket Booking System

A full-stack event ticketing application: browse events, book tickets, manage
bookings, and administer events. Built with **FastAPI + PostgreSQL** on the
backend and **React + Vite + TypeScript + Tailwind** on the frontend.

> **Deployment status:** the application is verified locally and with Docker
> Compose. Public deployment on free-tier hosting (Vercel/Netlify + Render +
> Neon) is prepared in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md); the live URLs
> are published there once the free-tier accounts are connected.

---

## Features

**Authentication & authorization**
- Email + password registration with a password strength policy
  (8+ chars, upper, lower, digit, special character)
- JWT access tokens (HS256, `sub`/`email`/`role` claims) plus refresh tokens
- Argon2id password hashing
- Role-based access control: `admin` endpoints reject non-admins with `403`
- Account bootstrap: registering `ADMIN_BOOTSTRAP_EMAIL` creates the first admin
- Route guards on the frontend (`RequireAuth`, `RequireAdmin`, `PublicOnly`)
  that render nothing while the session is being validated

**Events**
- Admin-only create / update / delete
- Every user can list upcoming events, search, and filter
- Filters: name, venue, category, date range (`date_from`/`date_to`), price range
- Sorting: `starts_at_asc`, `starts_at_desc`, `price_asc`, `price_desc`,
  `name_asc`, `name_desc`
- Pagination with `limit` (1-100) and `offset`
- Business rules: unique `event_code`, `starts_at` must be in the future,
  events with bookings cannot be deleted, `total_seats` cannot drop below the
  number of already booked seats

**Booking**
- Authenticated users book any number of available tickets for an event that
  has not started
- Concurrency-safe inventory update:
  `UPDATE events SET seats_available = seats_available - :tickets WHERE id = :id AND seats_available >= :tickets`
  so overselling is impossible even under parallel requests
- Price snapshot: the booking stores `ticket_price_at_booking` and `total_price`
  computed with `Decimal`
- Booking history rows (`booked` / `cancelled`) are written in the same
  transaction
- Cancellation restores seats atomically, is restricted to the booking owner
  (`403` otherwise) and to events that have not started
- `GET /api/bookings/me` returns the user's bookings (newest first, paginated)
  including an event summary and a `can_cancel` flag

**Frontend**
- Login, registration, logout (token kept in `sessionStorage`)
- Event list with search, filters, sorting, pagination
- Event detail page (`/events/:eventId`)
- Booking modal with quantity stepper, live total, duplicate-submit guard and
  a confirmation panel
- My bookings page with status badges, event details and cancellation
- Admin dashboard: event table (past and future), create/edit/add-seats/delete
- Loading, empty and error states for every data view, responsive layout

---

## Technology stack

| Layer      | Technology |
| ---------- | ---------- |
| Backend    | Python 3.11, FastAPI, SQLAlchemy 2 (async), Alembic, Pydantic v2 |
| Database   | PostgreSQL 16 (asyncpg driver) |
| Auth       | JWT (python-jose), Argon2id (argon2-cffi) |
| Tests      | Pytest, pytest-asyncio, Testcontainers (PostgreSQL) |
| Frontend   | React 19, TypeScript, Vite, React Router 7, Tailwind CSS v4 |
| FE tests   | Vitest, React Testing Library, jsdom |
| Containers | Docker, Docker Compose, nginx |
| CI         | GitHub Actions |

---

## Architecture

 
### Production deployment
 
```mermaid
flowchart LR
  U["Browser"] -->|HTTPS| V["Vercel<br/>React SPA (static)<br/>rewrites /api/* and /health"]
  V -->|proxied request| R["Render free web service<br/>FastAPI in Docker<br/>alembic upgrade head at start"]
  R -->|asyncpg over TLS| N[("Neon PostgreSQL")]
```
 
`frontend/vercel.json` rewrites `/api/*` and `/health` to the Render service, and the
production bundle calls the API on its own origin when `VITE_API_URL` is unset, so the
browser only talks to the origin that served the page. `CORS_ORIGINS` on the backend is
still enforced for direct cross-origin calls.
 
### Local Docker Compose stack
 
```mermaid
flowchart LR
  B["Browser"] -->|"http://localhost:8080"| F["nginx<br/>React build"]
  B -->|"http://localhost:8000 (VITE_API_URL)"| A["FastAPI<br/>alembic upgrade head at start"]
  A --> P[("PostgreSQL 16<br/>port 5432")]
```
 
By default the compose frontend is built with `VITE_API_URL=http://localhost:8000`, so
the browser calls the backend directly. The nginx config also proxies `/api` to the
backend service for builds that use the same origin.
 
### Backend layers
 
API routes -> services (business rules) -> repositories (SQL) -> SQLAlchemy models.
Routers stay thin, services never commit, and dependencies (database session, clock) are
injected, so tests can replace the clock to check time-based rules.
 
### Transactions and concurrency
 
- Each request runs in one transaction (`session.begin()`); it commits on success and rolls back on error.
- **Booking** reduces seats with one conditional statement:
  `UPDATE events SET seats_available = seats_available - :n WHERE id = :id AND seats_available >= :n AND starts_at > :now RETURNING ...`.
  Two buyers can never both take the last seat.
- **Cancellation** locks the booking row (`SELECT ... FOR UPDATE`) before restoring seats, so cancelling the same booking twice at the same moment restores the seats only once.
- A concurrency test fires 20 simultaneous bookings at a 10-seat event and expects exactly 10 to succeed.
 
---

## Repository structure

```
```
.
|-- backend/
|   |-- app/
|   |   |-- api/v1/          auth, events, bookings and health routes
|   |   |-- core/            config, database, security, clock, exceptions
|   |   |-- models/          SQLAlchemy models
|   |   |-- repositories/    data access (SQL)
|   |   |-- schemas/         Pydantic request/response models
|   |   |-- services/        business rules
|   |   |-- utils/
|   |   `-- main.py          FastAPI application
|   |-- alembic/versions/    database migrations
|   |-- tests/
|   |   |-- unit/
|   |   `-- integration/     tests against real PostgreSQL (Testcontainers)
|   |-- Dockerfile
|   `-- pyproject.toml
|-- frontend/
|   |-- src/
|   |   |-- api/             typed fetch client
|   |   |-- components/      app components; components/ui = reusable UI kit
|   |   |-- context/         AuthContext
|   |   |-- lib/             validation, formatting, query building
|   |   |-- pages/           Login, Register, Dashboard, Bookings, Admin, ...
|   |   `-- test/            Vitest tests
|   |-- vercel.json          Vercel config (SPA fallback and API proxy)
|   |-- Dockerfile
|   |-- nginx.conf
|   `-- package.json
|-- docs/
|   |-- DEPLOYMENT.md        deployment runbook
|   `-- AI_TRANSPARENCY.md   AI usage record
|-- prompts/                 AI chat history
|-- .github/workflows/ci.yml CI: backend pytest, frontend lint/type check/tests/build
|-- docker-compose.yml       local stack: PostgreSQL + backend + frontend
|-- render.yaml              Render blueprint for the backend
|-- netlify.toml             alternative frontend config (not used by the live site)
|-- .env.example
`-- AGENTS.md                rules given to the AI coding agent
```
 
---
---

## Prerequisites

- Python 3.11+ and Node 20+
- Docker + Docker Compose (for the containerised stack and the backend tests)
- PostgreSQL 16, or let Docker Compose provide it

---

## Local installation

### 1. Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate     macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env          # then edit .env
```

`.env` minimum:

```dotenv
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/eventbooker
JWT_SECRET=<48 random characters>
JWT_REFRESH_SECRET=<another 48 random characters>
ADMIN_BOOTSTRAP_EMAIL=admin@example.com
CORS_ORIGINS=http://localhost:5173,http://localhost:8080
```

Create the schema and start the API:

```bash
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

API docs (development only): http://localhost:8000/docs

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env          # VITE_API_URL=http://localhost:8000
npm run dev                   # http://localhost:5173
```

### 3. Create the first administrator

```bash
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"AdminPass123!","full_name":"Admin"}'
```

The address configured in `ADMIN_BOOTSTRAP_EMAIL` is automatically given the
`admin` role; every other registration is a normal user.

---

## Docker Compose

```bash
docker compose up --build
# frontend  http://localhost:8080
# backend   http://localhost:8000  (docs at /docs)
# database  localhost:5432 (postgres/postgres, db eventbooker)
```

The backend container runs `alembic upgrade head` before starting uvicorn, so
the schema is created on first boot. `DATABASE_URL` is pinned to the compose
network host on purpose - a host-level value from `.env` (`localhost`) would
break the container. Values such as `JWT_SECRET`, `ADMIN_BOOTSTRAP_EMAIL` and
`CORS_ORIGINS` still come from `.env` when present, and the compose frontend
origins are always appended to `CORS_ORIGINS`.

---

## Testing

| Check | Command |
| ----- | ------- |
| Backend unit + integration tests | `cd backend && pytest -q` |
| Frontend unit/component tests | `cd frontend && npm test` |
| Frontend lint | `cd frontend && npm run lint` |
| Frontend type check | `cd frontend && npx tsc -b` |
| Frontend production build | `cd frontend && npm run build` |
| Compose file validation | `docker compose config` |

The backend tests start a disposable PostgreSQL 16 container via
Testcontainers, so Docker must be running. Last run: **88 passed** (backend) and
**75 passed** (frontend).

---

## API documentation

All responses use a standard error envelope:

```json
{ "error": { "code": "INSUFFICIENT_INVENTORY", "message": "Only 5 seats available" } }
```

| Method | Path | Auth | Notes |
| ------ | ---- | ---- | ----- |
| `GET` | `/health` | - | Health probe, returns `{"status":"ok"}` |
| `POST` | `/api/auth/register` | - | Creates a user (201). `ADMIN_BOOTSTRAP_EMAIL` becomes admin |
| `POST` | `/api/auth/login` | - | Returns `access_token`, `token_type`, `expires_in`; sets a refresh cookie |
| `GET` | `/api/auth/me` | Bearer | Current user profile |
| `POST` | `/api/auth/change-password` | Bearer | Change your password (`current_password` + `new_password`, strength policy, must differ) |
| `GET` | `/api/auth/admin-only` | Admin | Admin guard probe |
| `POST` | `/api/events` | Admin | Create event (201); unique `event_code`, future `starts_at` |
| `GET` | `/api/events` | Bearer | Upcoming events, paginated, sortable |
| `GET` | `/api/events/search` | Bearer | Filters + sort, paginated |
| `GET` | `/api/events/{event_id}` | Bearer | Single event |
| `PUT` | `/api/events/{event_id}` | Admin | Update event; `total_seats` cannot go below booked seats |
| `DELETE` | `/api/events/{event_id}` | Admin | 204; 409 if the event has bookings |
| `POST` | `/api/events/{event_id}/book` | Bearer | Book tickets (201); 409 if the event started or seats are short |
| `POST` | `/api/events/{event_id}/add-seats` | Admin | Increase `total_seats` and `seats_available` |
| `GET` | `/api/bookings/me` | Bearer | User's bookings, newest first, paginated |
| `POST` | `/api/bookings/{booking_id}/cancel` | Bearer (owner) | Cancel + restore seats; 403 for another user's booking |

Interactive OpenAPI documentation is served at `/docs` and `/redoc` when the
backend runs locally.

Example booking response (note `event` and `can_cancel`, which the frontend
uses to render My Bookings):

```json
{
  "id": "5c3ccd8f-â€¦",
  "event_id": "â€¦",
  "tickets": 2,
  "ticket_price_at_booking": "59.99",
  "total_price": "119.98",
  "status": "confirmed",
  "cancelled_at": null,
  "event": { "name": "Rock Night", "venue": "Wembley Arena", "â€¦": "â€¦" },
  "can_cancel": true
}
```

---

## Deployment

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for the complete free-tier
runbook (Neon PostgreSQL + Render backend + Vercel/Netlify frontend), the
environment variables each service needs, and the free-tier limitations.

---

## Known limitations

- The backend sleeps on Render's free tier after 15 minutes of inactivity; the
  first request afterwards takes up to a minute.
- Free-tier PostgreSQL (Neon) has a storage cap and may also idle; a migrated
  database that was deleted cannot be recovered.
- Refresh tokens are issued as JWTs and only the access token is stored
  client-side (`sessionStorage`, cleared when the tab closes); a full refresh
  flow (endpoint + rotation) is not implemented.
- Admin role is assigned implicitly through `ADMIN_BOOTSTRAP_EMAIL`; there is
  no UI to promote an existing user.


---

## Live deployment

| Component | Provider (free tier) | URL |
| --------- | -------------------- | --- |
| Frontend  | Vercel Hobby         | https://event-ticket-booking-system-qf97.vercel.app |
| Backend   | Render free web service (Docker) | https://eventbooker-api.onrender.com |
| PostgreSQL| Neon free plan (direct endpoint) | `ep-flat-rice-bd7440i0.c-8.us-east-2.aws.neon.tech` |

**How the halves connect.** `frontend/vercel.json` reverse-proxies `/api/*` and
`/health` to the Render service, and the production bundle calls the API on its
own origin (`window.location.origin`) when `VITE_API_URL` is unset. The browser
therefore only ever talks to the origin that serves the frontend - no CORS
negotiation is needed between `*.vercel.app` and `*.onrender.com`.
`CORS_ORIGINS` on the backend is still enforced for direct cross-origin API
calls.

The backend container runs `alembic upgrade head` before uvicorn starts, so the
schema is created on the Neon database at first boot; `/health` returns
`{"status":"ok"}`. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the exact
environment variables and the steps that were taken.
