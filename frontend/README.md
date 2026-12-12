# Event Ticket Booker — Frontend

React + Vite + TypeScript single-page application for the Event Ticket Booking
System. Every screen talks to the real FastAPI backend (`VITE_API_URL`); there
is no mocked data.

## Stack

- React 19, TypeScript, Vite 8, React Router 7
- Tailwind CSS v4 (via `@tailwindcss/vite`, CSS-first configuration)
- Vitest + React Testing Library + jsdom
- oxlint for linting

## Structure

```
src/
  api/client.ts        typed fetch client (Bearer token, error envelope)
  context/AuthContext  token/user state, api client, login/logout, session bootstrap
  components/          Navbar, EventCard, SearchBar, BookingModal
  components/ui/       Button, Input, Select, Modal, Badge, Card, EmptyState,
                       Skeleton, Spinner, Toast
  lib/                 validation, formatting, search-query building
  pages/               Login, Register, Dashboard, EventDetails, Bookings, Admin, NotFound
  types.ts             API models shared with the backend schemas
  test/                Vitest + React Testing Library tests
```

## Environment

| Variable | Description | Default |
| -------- | ----------- | ------- |
| `VITE_API_URL` | Origin of the FastAPI backend. Baked into the bundle at build time, so set it before `npm run build`. | `http://localhost:8000` |

```bash
cp .env.example .env
```

## Commands

```bash
npm install
npm run dev          # dev server on http://localhost:5173
npm run build        # type-check + production build to dist/
npm run preview      # serve the production build locally
npm test             # unit/component tests (vitest --run)
npm run lint         # oxlint
npx tsc -b           # TypeScript project references check
```

## Routing and access control

| Route | Access |
| ----- | ------ |
| `/login`, `/register` | public (signed-in users are redirected to `/dashboard`) |
| `/dashboard` | authenticated users |
| `/events/:eventId` | authenticated users |
| `/bookings` | authenticated users |
| `/admin` | authenticated **admin** users |
| anything else | 404 page |

The access checks live in `App.tsx` (`RequireAuth`, `RequireAdmin`,
`PublicOnly`). They render a loading indicator only while the stored token is
being validated against `/api/auth/me`; protected components never mount for
anonymous visitors.

## Authentication details

- The access token is kept in `sessionStorage` (cleared when the tab closes;
  no token is ever placed in `localStorage` or a non-HttpOnly cookie).
- `AuthContext` memoises the API client so that effects do not refetch on every
  render.
- Logging in with an expired/invalid token clears the session automatically.
- `Role` is read from `/api/auth/me`, so admin-only navigation items and the
  admin route guard reflect the server state, not client data.

## Docker

```bash
docker build -t eventbooker-frontend .
docker run -p 8080:80 eventbooker-frontend
```

`Dockerfile` is a two-stage build (Node 20 build → nginx runtime) with an SPA
fallback in `nginx.conf`, and an optional `/api` reverse proxy to a backend
service named `backend` for the Compose network.