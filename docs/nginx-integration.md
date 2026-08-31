# nginx in Blindspot (reverse proxy + HTTPS)

> Documentation of how **nginx** is integrated into the project.
> In production, nginx is the **single entry point** of the stack: it terminates TLS,
> serves the static SPA and reverse-proxies the backend (REST + WebSocket). This
> satisfies the ft_transcendence *Security concerns*: **HTTPS everywhere**, **`wss`**
> instead of `ws`, a **SPA** site, and a **single-command** launch (`make`).

---

## 1. Overview

In production, **only nginx publishes a port on the host** (`8443`). The NestJS backend and
PostgreSQL stay on the **internal Docker network** (`transcendence`) and are never exposed —
the attack surface is reduced and all traffic comes through a single door.

```
                       ┌──────────── nginx (443 inside the container) ─────────┐
browser ────8443─────▶ │  /                → static files (SPA, dist/)          │
  (https / wss)        │  /auth /users …   → proxy_pass http://backend:3000     │
        │              │  /socket.io/      → proxy_pass backend:3000 + Upgrade  │
        └── 80 ──▶ 301 │  (HTTP → HTTPS redirect)                              │
                       └───────────────────────────────────────────────────────┘
                            backend:3000 and postgres:5432 = internal network only
```

The application is reachable at **https://localhost:8443** (the container listens on `443`,
published as `8443` on the host — see `docker-compose.yml`).

---

## 2. Request routing (`nginx/nginx.conf`)

The config defines two `server` blocks:

**a. HTTP → HTTPS redirect**

```nginx
server {
    listen 80;
    server_name localhost;
    return 301 https://$host$request_uri;
}
```

**b. HTTPS server (the core)**

```nginx
server {
    listen 443 ssl;
    server_name localhost;

    ssl_certificate     /etc/nginx/certs/cert.pem;
    ssl_certificate_key /etc/nginx/certs/key.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;

    root  /usr/share/nginx/html;
    index index.html;

    # SPA: any unknown route falls back to index.html (client-side routing).
    location / {
        try_files $uri $uri/ /index.html;
    }

    # REST API -> NestJS backend.
    location ~ ^/auth/google {
        proxy_pass http://backend:3000;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }

    location ~ ^/(auth|users|friends|chat|replay) {
        # A direct browser navigation to an API prefix (typed URL, stale
        # bookmark, reload without the right SPA path, …) has no matching
        # NestJS route and would otherwise show a raw backend error instead
        # of the app. Sec-Fetch-Mode: navigate is only sent by top-level
        # navigations, never by the SPA's own fetch()/XHR calls, so this
        # sends those navigations back to the SPA instead of the backend.
        if ($http_sec_fetch_mode = navigate) {
            return 302 $scheme://$http_host/;
        }

        proxy_pass http://backend:3000;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }

    # WebSocket (Socket.IO) -> backend, with upgrade to switch to wss.
    location /socket.io/ {
        proxy_pass http://backend:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade    $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host       $host;
        proxy_set_header X-Forwarded-Proto https;
    }
}
```

Behaviours to keep in mind:

- **SPA**: `try_files … /index.html` returns `index.html` for any unknown route, letting
  `react-router-dom` handle navigation client-side (an F5 on `/profile` works).
- **REST**: the `auth`, `users`, `friends`, `chat`, `replay` prefixes are forwarded to
  `backend:3000`. The `X-Forwarded-Proto https` header tells NestJS it sits behind TLS
  (correct `Secure` cookies and OAuth redirects).
- **`/auth/google` bypass**: matched by its own `location`, placed *before* the generic
  REST block, so it always reaches the backend even though it's a real top-level browser
  navigation (`window.location.href = "/auth/google"` in `LoginPage.tsx`, needed to kick
  off the Google OAuth redirect chain).
- **Navigation guard on the REST block**: without it, typing/reloading e.g.
  `/replay/123` directly hit `backend:3000`, which has no route for it and returned a raw
  JSON error instead of the app. The `if ($http_sec_fetch_mode = navigate)` check only
  matches top-level browser navigations (never the SPA's own `fetch()`/`XHR`, and never
  `<img src="/users/:id/avatar">`, sent with `Sec-Fetch-Dest: image`) and sends them back
  to the SPA with `return 302 $scheme://$http_host/`. `$http_host` (not `$host`) is
  required to keep the `:8443` port in the redirect. This is a progressive enhancement:
  clients that don't send `Sec-Fetch-Mode` (Safari < 16.4, non-browser HTTP clients) skip
  the `if` and fall through to `proxy_pass` unaffected, same as before.
- **WebSocket**: `location /socket.io/` adds the `Upgrade`/`Connection` headers, so the
  connection transparently becomes **`wss://`** since nginx terminates TLS.

---

## 3. Image & build (`frontend/Dockerfile`, `prod` target)

nginx is **not** a standalone service: the production container is built by the multi-stage
**`frontend/Dockerfile`**, whose final `prod` stage is based on `nginx:alpine`. The same
Dockerfile also compiles the **Rust → WASM** chess engine and builds the frontend.

```dockerfile
# … wasm-builder stage (Rust -> WASM) then build stage (npm run build) …

# prod: nginx serves the static bundle and reverse-proxies the backend.
FROM nginx:alpine AS prod
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80 443
CMD ["nginx", "-g", "daemon off;"]
```

The WASM build is driven by the `WASM_CARGO_FLAGS` arg: prod passes `--no-default-features`
(max performance, debug stats off), dev leaves it empty.

---

## 4. Production orchestration (`docker-compose.yml`)

The service is named `nginx` but is built from `frontend/Dockerfile` (`prod` target):

```yaml
  nginx:
    container_name: nginx
    build:
      context: .
      dockerfile: frontend/Dockerfile
      target: prod
      args:
        WASM_CARGO_FLAGS: "--no-default-features"
    ports:
      - "8443:443"
    volumes:
      - ./nginx/certs:/etc/nginx/certs:ro   # generated certs, mounted read-only
    depends_on:
      - backend
    networks:
      - transcendence
```

Key points:

- **nginx is the only service that publishes a port** (`8443:443`). `backend` and `postgres`
  have **no** `ports:` section → they are reachable only over the internal network.
- The backend receives `FRONTEND_URL` and `GOOGLE_CALLBACK_URL` from the `*_PROD` variables
  in `.env` (see §6).
- The TLS certificates are mounted read-only from `./nginx/certs`.

---

## 5. Self-signed TLS certificates (`scripts/gen-certs.sh`)

Certificates are generated **before** the stack starts. The Makefile chains `certs` then
`up`:

```make
up: certs
	$(COMPOSE) up --build -d

certs:
	./scripts/gen-certs.sh
```

`gen-certs.sh` is **idempotent** (it does not regenerate if `nginx/certs/cert.pem` exists)
and builds the **SAN** from `PUBLIC_HOST` (read from `.env`):

- `PUBLIC_HOST=localhost` → `SAN=DNS:localhost,IP:127.0.0.1`.
- `PUBLIC_HOST=10.13.12.4.nip.io` → the script detects the hostname **and** extracts the
  embedded IP → `SAN=DNS:localhost,IP:127.0.0.1,DNS:10.13.12.4.nip.io,IP:10.13.12.4`.

That last case enables valid **HTTPS over a LAN** (multiple machines), whether the app is
reached by the `nip.io` name or by IP directly — see §8.

> Since the certificate is self-signed, the browser shows a security warning on first
> visit: this is expected locally, accept it to continue.

---

## 6. Client side: same origin (dev **and** prod)

Because everything goes through nginx in production, the frontend uses **no hard-coded
URLs**:

- **REST**: `fetch("/auth/…")` calls are relative → same origin.
- **WebSocket** (`frontend/src/context/SocketContext.tsx`): the socket is opened with no
  URL, so on the current origin:

  ```ts
  // Same origin: nginx (prod) / Vite proxy (dev) forwards /socket.io to the
  // backend, so this becomes wss automatically over HTTPS.
  const s = io({ auth: { token: accessToken } });
  ```

- **Backend CORS**: driven by the `CORS_ORIGIN` variable (comma-separated list). In prod
  everything is same-origin; the value mainly serves dev / LAN origins:

  ```ts
  origin: process.env.CORS_ORIGIN?.split(',') ?? [
    'http://localhost:5173',
    'https://localhost:8443',
  ],
  credentials: true,
  ```

- **Google OAuth**: `GOOGLE_CALLBACK_URL_PROD` must point to the HTTPS origin served by
  nginx (e.g. `https://localhost:8443/auth/google/callback`) **and** be declared exactly
  the same way in the Google Cloud console, otherwise Google login breaks.

---

## 7. Dev vs Prod

nginx is used **only in production**. In development we keep Vite hot-reload:

| | **Dev** (`docker-compose.dev.yml`, `make dev`) | **Prod** (`docker-compose.yml`, `make`) |
|---|---|---|
| Entry point | Vite server (`:5173`) | nginx (`:8443`) |
| Frontend | `vite dev` (hot-reload) | static `dist/` build served by nginx |
| REST / WS relay | **Vite proxy** (`frontend/vite.config.ts`) | **nginx** (`nginx.conf`) |
| TLS | no (`http`/`ws`) | yes (`https`/`wss`) |
| Exposed ports | `5173`, `3000`, `5432`, `5555` (Prisma Studio) | `8443` only |

The Vite proxy mirrors nginx's routing targets so the frontend code is identical in both
environments:

```ts
// frontend/vite.config.ts
const proxy = {
  "/auth":      { target: "http://backend:3000", changeOrigin: true },
  "/users":     { target: "http://backend:3000", changeOrigin: true },
  "/friends":   { target: "http://backend:3000", changeOrigin: true },
  "/chat":      { target: "http://backend:3000", changeOrigin: true },
  "/replay":    { target: "http://backend:3000", changeOrigin: true },
  "/socket.io": { target: "http://backend:3000", ws: true },
};
```

> **Known gap**: the `Sec-Fetch-Mode: navigate` guard described in §2 only exists in
> `nginx.conf`. The Vite proxy has no equivalent, so in dev a direct browser navigation to
> e.g. `/replay/123` still hits the backend and shows a raw error instead of redirecting to
> the SPA. Not mirrored (yet) because it only matters for prod-like manual testing.

---

## 8. LAN & OAuth (`nip.io`)

Google rejects **raw IP addresses** as *Authorized redirect URIs* (only `localhost` or real
hostnames). To play across several machines on the network while keeping OAuth working, we
use the **`nip.io`** wildcard DNS: `10.13.12.4.nip.io` resolves to the LAN IP `10.13.12.4`
but remains a **hostname** Google accepts.

Typical `.env` configuration:

```
PUBLIC_HOST=10.13.12.4.nip.io
FRONTEND_URL_PROD=https://10.13.12.4.nip.io:8443
CORS_ORIGIN=https://10.13.12.4.nip.io:8443,https://10.13.12.4:8443,https://localhost:8443,http://localhost:5173
GOOGLE_CALLBACK_URL_PROD=https://10.13.12.4.nip.io:8443/auth/google/callback
```

Thanks to the **same-origin entry point on `:8443`**, a **single** callback URL needs to be
declared on Google's side, and the certificate (SAN with both name and IP, §5) stays valid
in both cases.

---

## 9. Run & verify

```bash
make          # generates the certs (make certs) then builds + starts the prod stack
# -> https://localhost:8443
make logs     # follow the containers' logs
make down     # stop (the DB volume is kept)
```

Things to check after startup:

- **HTTPS**: `https://localhost:8443` responds, `http://localhost:8443` redirects with 301.
- **SPA**: an F5 on an internal route (e.g. `/profile`) returns the app, not a 404.
- **REST**: email/password login works (`/auth/...`).
- **Direct navigation to an API prefix**: typing `/replay/123` (or any `/auth`, `/users`,
  `/friends`, `/chat` path) in the address bar redirects to the SPA at `https://<host>:8443/`
  — same host **and** port — instead of showing a raw backend error.
- **WebSocket**: the `wss` connection is established (real-time game, presence, chat).
- **Google OAuth**: Google login completes (same-origin HTTPS callback).
- **Isolation**: `backend:3000` and `postgres:5432` are **not** reachable from the host in
  production.