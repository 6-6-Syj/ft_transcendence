# Frontend Review Guide

## 1. Overview

The frontend is a **React SPA** (Single Page Application) written in
**TypeScript**, styled with **Tailwind CSS v4**. It talks to the NestJS
backend in two ways:

- **HTTP (fetch)** for all classic CRUD operations (auth, profile, friends,
  chat, replay) → `api/` folder.
- **WebSocket (Socket.IO)** for real-time features (ongoing games, chat,
  invitations, online/offline status) → `context/SocketContext.tsx`.

Overall flow: a **page** (`pages/`) assembles **components**
(`components/`), delegates logic to **hooks** (`hooks/`), which call the
**API** (`api/`) and/or listen to the **socket**, all wired into the
**global state** exposed by the **contexts** (`context/`).

```
src/
├── api/          HTTP calls to the backend (fetch)
├── components/   reusable UI building blocks
├── context/      shared global state (React Context)
├── hooks/        reusable business logic (state + effects)
├── lib/          generic utilities (toast, cn, validation)
├── pages/        full screens, routed by React Router
├── babylon/      3D board engine (out of scope for this guide)
├── wasm/         bindings for the Rust chess engine compiled to WASM
└── webworker/    web worker
```

---

## 2. Tech stack

| Domain            | Tech                                     |
|--------------------|------------------------------------------|
| UI                 | React 18 (function components + hooks)  |
| Language           | TypeScript                              |
| Styling            | Tailwind CSS v4 (`@tailwindcss/vite`)   |
| Routing            | react-router-dom v6                     |
| Real-time          | socket.io-client                        |
| Icons              | react-icons (Google-style icon set)     |

Reference file: `frontend/package.json`.

---

## 3. Tooling

- **`vite.config.ts`**: configures the React and Tailwind plugins. It also
  defines a proxy used only by `make dev` (hot-reload) — in production this
  proxy is never involved, **nginx** takes on that reverse-proxy role
  instead (see §15).

---

## 4. Entry point: `main.tsx`

```tsx
<AuthProvider>
  <BrowserRouter>
    <SocketProvider>
      <GameProvider>
        <App />
      </GameProvider>
    </SocketProvider>
  </BrowserRouter>
</AuthProvider>
```

The nesting order **is not arbitrary**: each provider depends on the
previous one.
- `SocketProvider` needs `useAuth()` (the token) to open the connection →
  must sit under `AuthProvider`.
- `GameProvider` needs `useSocket()` → must sit under `SocketProvider`.

`React.StrictMode` is on (double-render in dev to catch side effects — it's
normal if some `useEffect` hooks fire twice in dev).

---

## 5. Routing — `App.tsx`

`App.tsx` defines all routes with react-router-dom's `<Routes>/<Route>`. A
few patterns worth understanding well:

- **`PublicRoute`**: redirects to `/dashboard` if already logged in (used on
  `/login`, `/register`, `/verify-email`...).
- **`PrivateRoute`**: redirects to `/` if not logged in. It **does not
  re-check** the session (no fresh `/auth/refresh` call): it simply trusts
  `authed`, which was already resolved at bootstrap by `AuthProvider` (see
  §6).
- **`PrivateLayout`**: shared layout for logged-in pages (NavBar + content +
  `SocialModule` side drawer).
- **`KeyedGamePage`**: a React trick — the `/game/:gameId` route is the same
  for every game, so React normally reuses the same `GamePage` component
  instance when only the id changes. Giving it `key={gameId}` forces React
  to **unmount/remount** the component on every new game instead of reusing
  the old one's state.

`App.tsx` also handles, at the root level (so it applies on any page):
- listening for `game_reconnected` (a player reconnecting after a drop is
  automatically sent back to their board, even if they were on another
  page);
- listening for `socket_error` → shows a toast;
- the Google OAuth callback (`?oauth=success` in the URL → `refreshSession()`
  then redirect).

---

## 6. Global state — `context/`

Three contexts, nested in this order: `Auth > Socket > Game`.

### `AuthContext.tsx` — the session's source of truth

Session model: **access token in memory (`useState`), refresh token in an
httpOnly cookie** (handled server-side, never read from JS). A third
cookie, **`hasSession`** (not httpOnly, just a hint), lets the app know
*without a network call* whether a session is probably active:

```ts
function hasSessionHint(): boolean {
  return document.cookie.split("; ").some(c => c.startsWith("hasSession="));
}
```

On app mount:
- if `hasSessionHint()` is false → no point calling the backend, go
  straight to `initializing = false` (user is clearly logged out);
- otherwise → call `/auth/refresh` (gets a new access token via the
  httpOnly cookie) then `/users/me` to load the profile.

Important point: **`loadSessionFromCookie` de-duplicates concurrent
calls** via `bootstrapSessionPromise` (a shared promise). If two components
trigger `refreshSession()` at the same time, only one network call
actually goes out.

What the context exposes: `user`, `authed`, `loading`, `initializing`,
`accessToken`, and the actions `login`, `logout`, `refreshSession`,
`updateUser`. `App.tsx` shows a "Loading..." screen while `initializing` is
true.

### `SocketContext.tsx` — the Socket.IO connection

A single socket connection for the whole app, opened **only if
authenticated**:

```ts
const s = io({ auth: { token: accessToken } });
```

No URL: the connection happens on the same origin (via the Vite proxy in
dev, nginx in prod), and automatically switches to `wss://` if the page is
served over HTTPS. The token is sent once, at connection time (in `auth`);
on the backend side, that's what authenticates the socket (see the
websocket guard on the NestJS side).

The context also reacts to one global event: `user_username_changed`
(syncs the username if it changed from another tab/device).

### `GameContext.tsx` — the currently active game

Only exists to answer "do I have a game in progress?" so that, for
example, a "Reconnect" button can be shown in the `NavBar` even if the
user is on another page. Listens for `game_start`, `game_reconnected`,
`game_over`, `game_cancelled`, and asks the server for the current state
(`game_recover`) on every socket connection.

---

## 7. API layer — `api/*.ts`

One file per business domain: `auth.ts`, `friends.ts`, `chat.ts`,
`profile.ts`, `replay.ts`. A convention shared by all of these files:

```ts
async function extractError(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (Array.isArray(body.message)) return body.message.join(", ");
    if (body.message) return body.message;
  } catch {}
  return `Error ${res.status}`;
}
```

- Each function makes a `fetch` call to a relative route (`/auth/login`,
  `/friends/list`...), with input/output typed via TypeScript
  `interface`/`type`.
- The JWT token is passed **as a parameter** by the caller (hook/page),
  never read from a global store inside `api/` — these files are pure,
  stateless helpers.
- `credentials: "include"` is used on routes that need to send the
  httpOnly cookie (login, refresh, logout...).

---

## 8. Authentication in detail

Full flow handled by `api/auth.ts` + `context/AuthContext.tsx` +
`pages/auth/*`:

1. **Register** (`RegisterPage`) → `POST /auth/register`.
2. **Login** (`LoginPage`) → `POST /auth/login`, returns `{ id, username,
   accessToken }` + sets cookies (httpOnly refresh + `hasSession`).
3. **Google OAuth**: a plain link `window.location.href = "/auth/google"`
   (full redirect, no fetch call); the return trip lands on
   `/dashboard?oauth=success`, intercepted in `App.tsx`.
4. **Refresh** → `POST /auth/refresh` (httpOnly cookie sent automatically
   by the browser): returns a new access token. Used at app bootstrap and
   nowhere else for now (no automatic retry on 401 in `api/` calls).
5. **Logout** → `POST /auth/logout` then local state cleanup.
6. **Forgot password**: `ForgotPasswordPage` (`requestPasswordReset`) →
   email with a link → `ResetPasswordPage` (`resetPassword` with the
   `token` from the URL, read via `useSearchParams`).
7. **Email change**: `ChangeEmail.tsx` (in the profile) → confirmation
   email → `ConfirmEmailChangePage` (`confirmEmailChange`), which then logs
   the user out (the backend revokes the tokens).
8. **Email verification**: `VerifyEmailPage`.

This logic lives in few files but touches a lot of pages; it's a good area
to re-read line by line to properly understand the token's lifecycle.

---

## 9. Real-time — Socket.IO

A pattern repeated in almost every hook/component that listens to the
socket (`useChat`, `useFriend`, `useGameClock`, `GameContext`,
`SocialModule`...):

```ts
useEffect(() => {
  if (!socket) return;
  const handler = (data) => {

  };
  socket.on("event_name", handler);
  return () => 
    socket.off("event_name", handler);
}, [socket, /* other deps */]);
```

Always the same `on`/`off` pair in the cleanup, to avoid duplicated
listeners when the component re-renders or the socket changes.

Main client-side events:

| Domain  | Events |
|----------|------------|
| Session  | `user_username_changed` |
| Friends  | `user_status_changed`, `friend_request:new`, `friend_request:accepted`, `friend_request:rejected`, `friend:removed`, `avatar_updated` |
| Chat     | `new_message`, `user_blocked`, `user_unblocked`, `user_typing`, `user_stop_typing`, `messages_read` |
| Game     | `game_invitation`, `game_invitation:sent`, `invitation_pending`, `invitation_declined`, `invitation_cancelled`, `game_start`, `game_recover`, `game_reconnected`, `game_over`, `game_cancelled`, `board_update`, `draw_offered`, `draw_declined`, `claim_timeout` |
| Errors   | `socket_error` |

---

## 10. Business hooks — `hooks/`

- **`useChat.ts`**: loads a conversation (REST), handles sending messages,
  blocked/blocking status, marking as read, real-time sync (new messages,
  typing, read receipts), and also — a bit separate from the rest — the
  **time-control picker** logic for proposing a game from the chat
  (`TIME_PRESETS`, custom time, bounds validation).

- **`useFriend.ts`**: friends list + pending requests, actions
  (send/accept/decline/remove, user search), with `refreshAll()` called
  after every relevant socket event rather than fine-grained state
  patching (except for status/avatar/username, which are updated in
  place).

- **`useGameClock.ts`**: rebuilds the white/black clocks from server
  snapshots (`board_update`, `game_start`, `game_reconnected`) then ticks
  the time down locally every 50ms between two syncs, based on an absolute
  timestamp (`turnStartedAt`) rather than a plain countdown — this avoids
  drift if the tab was left in the background. Emits `claim_timeout` when a
  clock hits 0.

- **`chessGameHooks.ts`**: small utility hooks shared by the game logic —
  `useNotice` (temporary flash message), `useChessBoardState` (refs for
  board/castling/en-passant/half-move state, used to rebuild a FEN),
  `useConnectionStage` (a display state machine: `loading` →
  `waiting_opponent` → `opponent_gone`, with a server-driven countdown),
  and `useDrawNegotiation` (draw offer/response with expiry timeouts). This
  file bridges to `babylon/useChessGame.ts`, which remains out of scope for
  this guide.

---

## 11. Components — `components/`

- **`UIChessComponents.tsx`**: generic UI building blocks for the "tavern"
  theme — `TavernButton`, `PillButton` (neutral/danger/active/success
  variants), `ParchmentPanel` (banner backgrounds), `OfflineTag`. A good
  entry point to understand the game's visual style.
- **`ChessBanners.tsx`**: the full-screen overlays shown during a game
  (difficulty pick, side pick, checkmate, game over,
  connecting/reconnecting, cancellation).
- **`GameTimers.tsx`**: `TimerChip`, formatted display of a remaining time
  with a "danger" style under 10s.
- **`NavBar.tsx`**: responsive navigation bar (mobile burger menu / desktop
  links), "Reconnect" button wired to `useGame()`, avatar loaded directly
  via `<img src="/users/{id}/avatar">` (no local state, the `onError`
  fallback hides the image if it doesn't exist).
- **`social/`**: the full social module.
  - `SocialModule.tsx`: the side drawer (floating button + panel with
    Friends/Chats tabs), centralizes all the game-invitation logic
    (`invite_game`, `accept_game`, `decline_game`, `cancel_invitation`) and
    redirects to `/game/:id` once a game starts.
  - `friends/`: friends list, pending requests, add-friend form.
  - `chat/`: conversation header, message list, input, proposing a game
    from chat.
  - `social.types.ts`: shared types (`ChatMessage`, `GameInvitation`,
    `SocialTab`...).
- **`profil/`**: profile editing, email change, game history, account data
  view.
- **`auth/`** and **`layout/AuthLayout.tsx`**: styled input/button + shared
  layout for the authentication pages.

---

## 12. Pages — `pages/`

| Page | Role |
|------|------|
| `HomePage` | Public showcase (logged out) |
| `DashboardPage` | Logged-in home, entry point into a game |
| `GamePage` | Game screen (full screen, HUD, banners, timers) — composes the Babylon canvas but all the React/HUD logic lives here |
| `ProfilePage` / `UserProfilePage` | Profile (own / another player's)     |
| `ReplayPage` | Replays a finished game from its list of FEN/moves (`api/replay.ts`), reuses the 3D engine in read-only mode via `mode: "replay"` |
| `pages/auth/*` | Login, Register, ForgotPassword, ResetPassword, VerifyEmail, ConfirmEmailChange |
| `pages/legal/*` | Layout + Privacy Policy / Terms of Service pages, content kept in sync with `docs/legal/*.md` |

---

## 13. Styling — Tailwind CSS v4

- **`index.css`**:
  ```css
  @config "../tailwind.config.ts";
  @import "tailwindcss";
  @import url('...Google fonts...');
  ```
  `@config` points explicitly to the `tailwind.config.ts` file. The rest of
  the file only holds a few shared CSS animations (`dot-blink` for the
  "...", `cm-rise` for banners appearing).
- **`tailwind.config.ts`**: extended theme with the "tavern" color palette
  (`tavern-bg`, `tavern-gold`, `parchment`...) and 3 font families
  (`font-tavern` = Grenze Gotisch, `font-ui` = Exo 2, `font-roboto`). These
  classes (`bg-tavern-bg`, `text-tavern-gold-light`...) show up everywhere
  in the components — understanding this palette makes the rest of the
  code much easier to read.
- **`lib/cn.ts`**: a small `clsx`-style helper (concatenates classes while
  filtering out falsy values), used for conditional classes.

---

## 14. Validation & user feedback

- **`lib/validation.ts`**: pure client-side validation rules (username,
  email, password, confirmation), reused by the auth/profile pages before
  the network call — the validation that actually matters stays
  server-side.
- **`lib/toast.ts`**: a tiny dependency-free notification system: creates a
  DOM container (`#toast-container`) once, adds/removes `<div>`s with a
  `setTimeout` for auto-dismiss. Called via `showToast(message, "success" |
  "error")` all over the place after an API call.

---

## 15. Build & deployment (prod)

The prod stack is driven entirely through `make` — there is **no**
separate `frontend` container in prod, the frontend is packaged *inside*
the `nginx` image.

**nginx's role** (`nginx/nginx.conf`), once the `nginx` image is running
(exposed on the host via `8443:443`, see `docker-compose.yml`):

- `/` → serves the SPA, falls back to `try_files ... /index.html`
  (client-side routing).
- `/auth/google` → dedicated proxy to the backend (OAuth route, no
  anti-direct-nav protection here since a browser redirect is exactly what
  is expected).
- `/auth`, `/users`, `/friends`, `/chat`, `/replay` → proxied to
  `http://backend:3000`, **with protection against direct navigation**: if
  the `Sec-Fetch-Mode: navigate` header is present (= someone typed the API
  URL directly into the address bar), nginx redirects to `/` instead of
  returning raw JSON.
- TLS is terminated here (self-signed certs generated by `make certs` /
  `scripts/gen-certs.sh` into `nginx/certs/`), all HTTP is redirected to
  HTTPS.

Application code (`fetch("/auth/...")`, `io()`) only ever knows relative
paths and never changes between dev and prod; only the proxy in front of
it (Vite in dev, nginx in prod) differs. The dev stack
(`docker-compose.dev.yml`, `make dev`) is for local hot-reload but isn't
what runs in prod — see §3 for the relevant `make` targets (`up`, `down`,
`re`, `build`, `status`, `logs`, `migrate`).