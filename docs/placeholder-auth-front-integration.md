# Placeholder — front / back / db integration (register, login, game)

> Tracking note for the **minimal and temporary** implementation wiring the front to
> the existing backend auth. Goal: register → login → game page flow, actually
> calling the NestJS backend + the Postgres DB.
>
> Date: 2026-06-21 — branch `dev`.

## User flow

1. On startup: **login page** (`login`).
2. "Sign up" link → **register** page (username / email / password ≥ 8 chars).
   On success → back to login.
3. Login → switch to the **game page** (chess vs bot).
4. "Play without an account" button → direct access to the game (the game is **not protected** by auth).

## What was added

| Item | File | Role |
|---|---|---|
| Vite proxy | `frontend/vite.config.ts` | routes `/auth` → `http://backend:3000` (same origin) |
| API helper | `frontend/src/api/auth.ts` | `register()` / `login()` via `fetch`, error handling |
| Register page | `frontend/src/pages/RegisterPage.tsx` | form → `POST /auth/register` |
| Login page | `frontend/src/pages/LoginPage.tsx` | form → `POST /auth/login` |
| Game page | `frontend/src/pages/GamePage.tsx` | Babylon scene + worker (logic moved from `App.tsx`) |
| Router | `frontend/src/App.tsx` | view switch `useState<'login'\|'register'\|'game'>` |

**Backend: no changes.** The `auth/register` and `auth/login` endpoints
already existed and are reused as-is.

## What is TEMPORARY / placeholder (to be revisited)

- **Vite proxy = dev only.** The Vite dev server does not exist in prod (the front
  is built as static there). → To be replaced by an **nginx reverse proxy** in front of the front
  that routes `/auth` to the backend (same origin, no CORS, simple cookies).
- **`useState` routing**: no real URL, the browser back button and refresh
  bring you back to the login screen. → Migrate to `react-router-dom` if this front becomes the base.
- **Token in `localStorage`**: we store `accessToken` + `username` on login, but there is
  **no automatic refresh** and no **wired logout**, and the token is not (yet)
  sent as `Authorization: Bearer` on protected routes.
- **Game not protected by auth** (deliberate choice: chess runs 100% client-side/WASM).
- **Minimal inline styles**, no CSS framework.
- **Light front-end validation** (required fields, password `minLength`); the real validation
  stays on the backend (`class-validator` DTO).

## Testing locally

1. `make dev` (build + up + Prisma migrations).
2. Open `http://localhost:5173` → login page.
3. Sign up; verify `POST /auth/register` (Network tab) then the account in the DB via
   `make check-db` (Prisma Studio) or `make db-shell`.
4. Log in; verify `POST /auth/login` (200, `accessToken` in the response, `refreshToken`
   cookie set) → switch to the game.
5. Play a move against the bot.
6. Wrong password → error message displayed in the form.
