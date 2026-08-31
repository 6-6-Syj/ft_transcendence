# Plan — Manual test register → login → chessboard

**Goal:** verify the full chain front → back → DB → back → front on the current state
of the project: a user registers, logs in, and lands on the chessboard page.

**Scope:** minimal UI, unstyled, just functional. No real routing/guard —
a simple React state switch drives the register → login → chessboard sequence.
The proper auth-flow UI remains jmagand's "Standard User Management" module;
what is built here does not duplicate it, just enough to validate the chain.

---

## Current state (checked before the plan)

- Backend (`backend/src/auth/`): `/auth/register`, `/auth/login`, `/auth/refresh`,
  `/auth/logout` already implemented (Prisma + bcrypt + JWT access/refresh).
  `JwtAuthGuard` is a global guard (`app.module.ts`), everything is protected except `@Public()` routes.
- **CORS not enabled** in `backend/src/main.ts` → a `fetch` from `localhost:5173` to
  `localhost:3000` fails as-is. To be added with `credentials: true` to let the
  `refreshToken` cookie through.
- Frontend (`frontend/src/App.tsx`): no auth UI, no routing — the Babylon chessboard
  is displayed directly, with no notion of a session.
- Docker stack (`db`, `backend`, `frontend`) already up via `docker-compose.dev.yml`.

---

## Steps

1. **Backend — enable CORS**
   In `main.ts`, add `app.enableCors({ origin: 'http://localhost:5173', credentials: true })`.
   Without this, nothing works from the browser.

2. **Frontend — `Register` component**
   Bare form (username / email / password) that POSTs to `/auth/register`,
   displays the message or the error returned by the backend.

3. **Frontend — `Login` component**
   Bare form (email / password) that POSTs to `/auth/login` with
   `credentials: 'include'` (for the refresh cookie), stores the received `accessToken` in state.

4. **Frontend — extract the chessboard into a `ChessBoard` component**
   Move the current content of `App.tsx` (Babylon canvas + worker) into its own component.
   The root component keeps a `"register" | "login" | "chess"` state that toggles the view:
   register → login → chess after success. No route guard, just the visual sequence.

5. **DB verification**
   After registering in the browser, verify via `docker exec` + `psql` (or Prisma Studio)
   that the `User` row actually exists with a hashed `passwordHash` (bcrypt).

6. **Login verification**
   Verify in the devtools that the `accessToken` is received in the JSON response and that the
   `refreshToken` cookie (httpOnly) is properly set, then that the switch to the chessboard happens.

7. **Replayable test script**
   Complete this document with the "step → action → expected result" checklist once
   the implementation is done, to be able to reproduce the test easily (yourself or a teammate).

---

## Out of scope

- Automated test (Playwright/Cypress) — only manual clicking in the browser here.
- Real routing / protected route guard — just a React state switch.
- Design/UX of the auth flow — belongs to the "Standard User Management" module (jmagand).
