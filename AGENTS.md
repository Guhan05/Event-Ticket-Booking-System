
# Incubyte Event Ticket Booking Assessment

## Objective
Build the official Incubyte Event Ticket Booking System assessment.

## Technology
- Backend: Python + FastAPI
- Database: PostgreSQL
- ORM: SQLAlchemy
- Migrations: Alembic
- Authentication: JWT
- Password hashing: Argon2
- Backend testing: Pytest
- Frontend: React + Vite
- Styling: Tailwind CSS
- Frontend testing: Vitest + React Testing Library
- Containerization: Docker

## Mandatory engineering rules

1. Follow genuine Test-Driven Development.
2. Write a failing test before implementing each feature.
3. Verify the test fails for the expected reason.
4. Implement the minimum code needed to pass.
5. Refactor only after tests pass.
6. Never fabricate test results or Git history.
7. Use small, focused commits.
8. Never commit secrets or .env files.
9. Follow SOLID principles and separation of concerns.
10. Validate all user input.
11. Use database transactions for booking and cancellation.
12. Prevent overselling through concurrency-safe inventory updates.
13. Enforce role-based authorization on admin endpoints.
14. Write meaningful error responses.
15. Document implementation decisions.

## Required functionality

Implement every endpoint and business rule in the official assessment PDF.

Do not omit:
- User registration and login.
- JWT authentication.
- Admin-only event CRUD.
- Event search and filtering.
- Ticket booking.
- Adding seats.
- Booking history.
- Booking cancellation.
- Ownership verification.
- Event start-time restrictions.
- Ticket inventory restoration.

## Git requirements

- Use descriptive conventional commits.
- Include the actual AI co-author trailer when AI contributes.
- Never rewrite history to manufacture TDD.
- Preserve the initial fresh repository commit.

## AI transparency

- Record OpenCode and the actual NVIDIA model used.
- Maintain complete original AI conversation exports.
- Do not fabricate or summarize conversation history.
- Keep the prompts directory in the repository.

## Workflow

Work in small stages.
Explain each stage before implementing it.
Do not proceed to the next stage until the current tests pass.
Never claim success without executing verification commands.
