# AI transparency record

- **Agent / harness:** OpenCode (coding agent harness)
- **Model:** NVIDIA **Step 5 Preview** (`provider: nvidia`,
  `model: stepfun-ai/step-5-preview`)
- **Repository contribution window:** 12 December 2026
- **Co-author trailer used on every AI-authored commit:**

  ```
  Co-authored-by: OpenCode (NVIDIA Stepfun Step 5 Preview) <AI@users.noreply.github.com>
  ```

## What was done by the AI in this window

1. Inspected the existing repository (backend API, frontend, Docker, tests).
2. Backend fixes and additions (test-first, 12 new tests written before the code):
   - timezone-naive datetime handling (HTML `datetime-local` input) so event
     creation/search no longer return 500
   - `422` instead of 500 for inverted `date_from`/`date_to`
   - `GET /api/events/{event_id}`
   - `sort=` on `/api/events` and `/api/events/search`
   - event summary + `can_cancel` in `BookingOut`
   - `has_started` computed in add-seats
   - `IntegrityError`-only handling in `auth_service`
   - SSL (`sslmode=require`) support for managed PostgreSQL
3. Frontend completion: fixed the auth flows and route guards, added the event
   detail and 404 pages, reworked search/booking/admin/my-bookings against the
   real API, added the design-system components and 51 new component tests.
4. Docker Compose corrections (frontend build context, CORS/DB URL leakage from
   a host-level `.env`).
5. Documentation: root README, `docs/DEPLOYMENT.md`, this file, `prompts/`.

## Provenance of the exported prompts

`prompts/session-2026-12-12.md` contains the verbatim request text that was sent
to the agent, including the follow-up answers about deployment credentials.
No dialogue has been invented, summarised or reconstructed.