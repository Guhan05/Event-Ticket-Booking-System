# Free-tier deployment runbook

Target architecture (all genuinely free tiers, no credit card):

| Component | Service | Free-tier facts to verify before deploying |
| --------- | ------- | ------------------------------------------ |
| PostgreSQL | **Neon** (free plan) | 0.5 GB storage, 1 project/region on the free plan, no credit card. Projects may idle; the database is not deleted when idle. |
| Backend (FastAPI, Docker) | **Render** free web service | 750 instance-hours/month, sleeps after 15 min idle, ~1 min cold start, no credit card for free web services. |
| Frontend (static SPA) | **Vercel** Hobby or **Netlify** Starter | 100 GB bandwidth/month (Vercel), 100 GB + 300 build minutes (Netlify), no credit card. |
| Source | **GitHub** (existing repo) | - |

Rejected alternatives, with the reason:

- **Render PostgreSQL** - free managed PostgreSQL is no longer offered.
- **Fly.io / Railway / Koyeb / Northflank** - require a card to create the
  free resource.
- **AWS** - explicitly out of scope (costs).

> Prices and limits change. Check the provider's pricing page before deploying;
  never enable a trial or enter payment details for this project.

---

## 1. PostgreSQL (Neon)

1. Create a free account at https://neon.tech (no credit card).
2. Create a project (PostgreSQL 16).
3. Copy the connection string, e.g.

   ```
   postgresql://USER:PASSWORD@ep-xxxx-yyyy.us-east-2.aws.neon.tech/dbname?sslmode=require
   ```

4. Convert it for the async driver - keep the `?sslmode=require` parameter, the
   backend translates it into an SSL connect argument automatically:

   ```
   postgresql+asyncpg://USER:PASSWORD@ep-xxxx-yyyy.us-east-2.aws.neon.tech/dbname?sslmode=require
   ```

   (Supabase pooler strings work the same way.)

## 2. Backend (Render)

1. Push this repository to GitHub (the `master` branch).
2. Render Dashboard → **New → Blueprint** → pick the repository. `render.yaml`
   defines the web service (Docker, `./backend/Dockerfile`, health check `/health`,
   free plan).
3. Set the *secret* environment variables in the Render dashboard (they are
   marked `sync: false` in `render.yaml` and are never committed):

   | Variable | Value |
   | -------- | ----- |
   | `DATABASE_URL` | the Neon URL from step 1 |
   | `JWT_SECRET` | `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
   | `JWT_REFRESH_SECRET` | another value from the same command |
   | `ADMIN_BOOTSTRAP_EMAIL` | the address that should become admin |
   | `CORS_ORIGINS` | `https://<your-frontend-domain>` (add more origins comma-separated) |

   `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS`, `PORT` already
   have safe defaults.
4. Deploy. The container runs `alembic upgrade head` before uvicorn starts, so
   the schema is created on first boot.
5. Verify: `curl https://<service>.onrender.com/health` → `{"status":"ok"}`.
6. Create the admin account through the public API:

   ```bash
   curl -X POST https://<service>.onrender.com/api/auth/register \
     -H "Content-Type: application/json" \
     -d '{"email":"<ADMIN_BOOTSTRAP_EMAIL>","password":"<strong password>","full_name":"Admin"}'
   ```

## 3. Frontend (Vercel or Netlify)

**Vercel**

1. Import the repository, root directory = `frontend`.
2. Framework preset: Vite. `vercel.json` already configures the build command,
   output directory, SPA rewrites and cache headers.
3. Environment variable: `VITE_API_URL = https://<render-service>.onrender.com`
   (this value is compiled into the bundle, so it must be the public backend URL
   and it must be set **before** the production build).
4. Deploy and open the generated `*.vercel.app` URL.

**Netlify**

1. New site from Git → this repository.
2. Base directory `frontend`, build command `npm run build`, publish directory
   `frontend/dist` (also encoded in `netlify.toml`).
3. Environment variable `VITE_API_URL = https://<render-service>.onrender.com`.
4. Deploy and open the generated `*.netlify.app` URL.

## 4. Connect the two halves

- Set `CORS_ORIGINS` on Render to the exact frontend origin(s), e.g.
  `https://eventbooker.vercel.app`. Redeploy the backend service afterwards -
  CORS is read at start-up.
- The frontend has no server-side component, so no backend allow-list is needed
  on Vercel/Netlify.

## 5. Smoke test the live deployment

```bash
BASE=https://<render-service>.onrender.com
curl $BASE/health
curl -X POST $BASE/api/auth/register -H 'Content-Type: application/json' \
  -d '{"email":"live@example.com","password":"LivePass123!","full_name":"Live"}'
curl -X POST $BASE/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"live@example.com","password":"LivePass123!"}'
# then in the browser: register/login, browse events, book, cancel, sign in as
# the admin and open /admin
```

Check the Render logs (`Logs` tab) and the browser console for CORS errors if
anything fails.

---

## Local reproduction of the production shape

Docker Compose runs the same three services on one machine:

```bash
docker compose up --build
# frontend http://localhost:8080   backend http://localhost:8000   db localhost:5432
```

Use it to rehearse the production flow (migrations at start-up, SPA fallback,
CORS against the container frontend origin) without touching the cloud.
## Verification performed (13 December 2026)

| Check | Result |
| ----- | ------ |
| `https://eventbooker-api.onrender.com/health` | `200 {"status":"ok"}` |
| Frontend `/`, `/dashboard`, `/bookings` (SPA fallback) | `200` |
| Frontend `/health` (proxied to the backend) | `200 {"status":"ok"}` |
| `POST /api/auth/register` through the proxy | `201` (row created in the Neon database) |
| `GET /api/events/search` without a token | `401 UNAUTHORIZED` envelope |
| Browser: login as a normal user | dashboard renders the event list from the API |
| Browser: event detail page | name, venue, price, seats, availability |
| Browser: book 2 tickets | confirmation with reference and total; seats 100 -> 98 |
| Browser: My Bookings | event details, status badge, cancel button |
| Browser: cancel booking | status `cancelled`, seats restored 98 -> 100 |
| Browser: admin login -> `/admin` | event table (past and future) and create-event modal |
| Backend migrations | `alembic upgrade head` runs in the container start command; schema present in Neon |

Notes from the deployment session:

- Render's free web service sleeps after inactivity; the first request after a
  sleep takes up to a minute (`{"status":"ok"}` eventually returns).
- Neon hands out `?sslmode=require&channel_binding=require`; the backend
  converts that into an asyncpg SSL connect argument
  (`app/core/database.build_engine_options`, covered by
  `backend/tests/unit/test_database.py`).
- Render reads `DATABASE_URL` from the service environment, not from the
  repository `.env`; `docker-compose.yml` pins its own container-network URL so
  a host-level `.env` cannot leak into the container.
- Vercel requires an email confirmation the first time a project is created
  from a new session; the project is created by the account owner.
