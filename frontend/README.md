# Event Ticket Booker - Frontend

## Overview

React + Vite + TypeScript frontend for the Event Ticket Booking System. Communicates with the backend API via JWT-authenticated REST endpoints.

## Tech Stack

- **React 19** with TypeScript
- **Vite** - build tool and dev server
- **React Router** - client-side routing
- **Tailwind CSS v4** - styling
- **Vitest** - unit testing
- **React Testing Library** - component testing
- **Argon2** - password hashing (backend)

## Project Structure

```
frontend/
├── src/
│   ├── api/
│   │   └── client.ts          # HTTP client with JWT auth
│   ├── context/
│   │   └── AuthContext.tsx    # Authentication context
│   ├── lib/
│   │   └── errors.ts          # APIError class
│   ├── pages/
│   │   ├── Login.tsx          # Login page
│   │   ├── Register.tsx       # Register page
│   │   ├── Dashboard.tsx      # Event listing with search & booking
│   │   ├── Bookings.tsx       # My bookings with cancel
│   │   └── Admin.tsx          # Admin event management
│   ├── components/
│   │   ├── EventCard.tsx      # Event display card
│   │   ├── SearchBar.tsx      # Search/filter form
│   │   └── BookingModal.tsx   # Ticket booking modal
│   └── test/
│       ├── setup.ts           # Test setup with jsdom
│       ├── apiClient.test.ts  # API client tests
│       ├── authContext.test.tsx  # Auth context tests
│       ├── Login.test.tsx     # Login page tests
│       └── Register.test.tsx  # Register page tests
├── .env.example               # Environment variables template
├── index.html                 # Entry HTML
├── vite.config.ts             # Vite config with Vitest
├── tailwind.config.js         # Tailwind config
├── postcss.config.js          # PostCSS config
├── tsconfig.json              # TypeScript config
└── package.json               # Dependencies & scripts
```

## Getting Started

### Prerequisites

- Node.js 18+
- Backend API running (see backend directory)

### Installation

```bash
cd frontend
npm install
```

### Configuration

Copy `.env.example` to `.env` and adjust:

```bash
cp .env.example .env
```

Edit `.env` to set `VITE_API_URL` if your backend is not at `http://localhost:8000`.

### Development

```bash
npm run dev
```

Starts the Vite dev server at `http://localhost:5173`.

### Testing

```bash
npm test
```

Runs Vitest in watch mode. Use `npm run test:run` for a single run.

### Production Build

```bash
npm run build
```

Builds to `dist/`.

## API Endpoints

The frontend consumes the following backend endpoints:

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| POST | /api/auth/register | Register user | No |
| POST | /api/auth/login | Login & get token | No |
| GET | /api/auth/me | Get current user | Yes |
| GET | /api/events | List upcoming events | Yes |
| GET | /api/events/search | Search events | Yes |
| POST | /api/events | Create event | Admin |
| PUT | /api/events/{id} | Update event | Admin |
| DELETE | /api/events/{id} | Delete event | Admin |
| POST | /api/events/{id}/book | Book tickets | Yes |
| POST | /api/events/{id}/add-seats | Add seats | Admin |
| GET | /api/bookings/me | My bookings | Yes |
| POST | /api/bookings/{id}/cancel | Cancel booking | Yes |

## Error Handling

All API errors follow the format:
```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "details": {}
  }
}
```

The frontend displays error messages inline and handles 401 (unauthorized) by clearing the session and redirecting to login.

## Security

- JWT tokens stored in sessionStorage (cleared on tab close)
- Tokens sent via `Authorization: Bearer` header
- 401 responses automatically clear session and redirect to login
- Password validation on client and server sides

## Testing Strategy

- Unit tests for API client and AuthContext
- Component tests for Login and Register pages
- Vitest + jsdom test environment
- `npm test` runs all tests in CI mode

## Browser Support

- Chrome, Firefox, Safari, Edge (latest)
- Mobile browsers (iOS Safari, Chrome Mobile)

## Responsive Design

- Mobile-first design with Tailwind CSS
- Breakpoints: 375px (mobile), 768px (tablet), 1280px (desktop)
- Navigation adapts to screen size

## AI Transparency

This frontend was developed with OpenCode (NVIDIA Nemotron 3.5 Super VL 120B A12B) assistance.