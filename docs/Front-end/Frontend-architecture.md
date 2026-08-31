# Frontend Architecture — `frontend/src`

This document describes the role of each folder in `frontend/src`.

## Overview

```
src/
├── api/          HTTP calls to the backend (fetch)
├── components/   reusable UI building blocks
├── context/      shared global state (React Context)
├── hooks/        reusable business logic (state + effects)
├── lib/          small generic utilities
└── pages/        full screens, routed by React Router
```

Overall flow: a **page** composes **components**, relies on **hooks** for
logic, which in turn call the **api**, all of it consuming the global state
exposed by the **context**. `lib/` provides cross-cutting utilities (toast,
CSS class handling) used everywhere.

---

## `api/`

Backend access layer: one file per business domain, each exposing `async`
functions that make `fetch` calls to the backend routes (same origin, via
the Vite proxy in dev / nginx in prod) and type the responses.

Each call uses the JWT token stored on the client side (`Authorization:
Bearer ...`), passed in as a parameter by the calling hooks/pages.

---

## `context/`

Global state shared via React Context, injected at the app level
(`App.tsx`) so it's accessible from any page or component.

- **`AuthContext.tsx`** — source of truth for the session: current user,
  access token, `loading`/`authed` state, `login`, `logout`,
  `refreshSession` functions. The whole UI depends on this context to know
  whether the user is logged in.
- **`SocketContext.tsx`** — the app's single Socket.IO connection, created
  as soon as the user is authenticated (token passed in `auth` at
  connection time). Acts as the real-time backbone for chat, game
  invitations, and friends' status.
- **`GameContext.tsx`** — tracks whether an active game exists for the user
  (listens for socket events such as `game_recover`), so that, for example,
  a "resume game" link can be shown in the navbar.

These three contexts are nested (`AuthProvider > SocketProvider >
GameProvider`), since each one depends on the previous one.

---

## `hooks/`

Reusable business logic combining React state + API calls + socket events,
to keep display components simple.

- **`useChat.ts`** — loads a conversation, handles sending messages, block
  state (blocked by me / I'm blocked), marking as read; also reacts to
  incoming socket events.
- **`useFriend.ts`** — loads the friends list and pending requests, exposes
  actions (send/accept/decline/remove a request, user search), and
  notifies via `showToast` on success/failure.

These hooks are consumed by the `social/` components (see below) to keep
data logic separate from rendering.

---

## `lib/`

Generic utilities, with no business-logic dependencies.

- **`cn.ts`** — a small CSS class-concatenation helper (`clsx`-style):
  filters out `false`/`null`/`undefined` values and joins the rest.
- **`toast.ts`** — toast notification system (success/error): creates a DOM
  container, shows/animates/removes messages. Used anywhere a user action
  needs quick visual feedback.

---

## `components/`

Reusable UI building blocks, from the most generic to the most specific.

---

## `pages/`

Full screens, mounted by the router (`react-router-dom`). Compose
`components/`, and rely on `context/` and `hooks/`.

- **`HomePage.tsx`** — public home page (logged out), product presentation
  with CTAs to login/register.
- **`DashboardPage.tsx`** — landing screen for logged-in users, entry point
  into the game.
- **`ProfilePage.tsx`** — profile page: account info, avatar, game history,
  friends list.
- **`ReplayPage.tsx`** — replays a finished or in-progress game from its
  FEN/move history (`api/replay.ts`), reusing the 3D engine in read-only
  mode.
- **`pages/auth/`** — screens for the authentication flow: `LoginPage`,
  `RegisterPage`, `ForgotPasswordPage`, `ResetPasswordPage`,
  `VerifyEmailPage`.
- **`pages/legal/`** — `LegalLayout` (shared layout), `PrivacyPage`,
  `TermsPage`; the content is kept manually in sync with
  `docs/legal/*.md`, which is the source of truth.
