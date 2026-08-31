# Infrastructure

The project runs as two Docker Compose stacks — **dev** (hot reload) and **prod** (static build). Both stacks have three services: a NestJS backend, a React/Vite frontend, and a chess bot compiled from Rust to WebAssembly. The WASM compilation is baked into the frontend image at build time — there is no separate bot service. The `Makefile` at the repo root is the single entry point for all operations.

---

## Must Have

- Docker with Compose v2 (`docker compose` not `docker-compose`)
- `make`

---

## Must Know — Commands

| Command | What it does |
|---|---|
| `make dev` | Start the dev stack with hot reload on `localhost:5173` |
| `make dev-re` | Rebuild + restart dev, keeping volumes (db) |
| `make` / `make re` | Start / rebuild the prod stack |
| `make dev-down` / `make down` | Stop one stack |
| `make down-all` | Stop both stacks (keep volumes + images) |
| `make nuke` | Destroy both stacks: containers + volumes (keep images) |
| `make nuke-hard` | nuke + remove images + clear the build cache (full reset) |
| `make logs` | Tail logs for the prod stack |

> `make dev` always serves an up-to-date bot: the build recompiles the WASM when
> `chess-engine/` changes, and the dev container re-syncs it on start. To fully reset
> the Rust build cache, use `make nuke-hard`.

---

## File Map

```
docker-compose.yml          prod stack
docker-compose.dev.yml      dev stack (hot reload + named volume for WASM)
frontend/Dockerfile         one file, targets: wasm-builder → node-base → dev / prod
backend/Dockerfile          multi-stage: target=dev runs start:dev, target=prod builds + prunes
chess-engine/                  Rust source for the chess engine, compiled to WASM inside the frontend image
Makefile                    single entry point for all docker compose commands
frontend/vite.config.ts     Vite config — sets port 5173 for both dev server and preview
```

---

## Dev vs Prod — why two compose files

### Dev (`docker-compose.dev.yml`)

- `npm run dev` runs `vite`, which serves with hot module replacement on **port 5173**
- `./backend/src` and `./frontend/src` are bind-mounted into their containers so file changes are picked up instantly without rebuilding
- The compiled WASM lives in a named Docker volume (`frontend_wasm`) mounted at `/app/src/wasm`. This protects it from the `./frontend/src` bind mount, which would otherwise shadow the entire `src/` folder and hide the WASM files baked into the image. The dev container re-copies the freshly built WASM into this volume on start, so it never goes stale (see The WASM Build)

### Prod (`docker-compose.yml`)

- The frontend image runs `vite build` then serves the static output with `vite preview` on **port 5173**
- No bind mounts — the image is self-contained
- The backend runs `npm run build` followed by `npm prune --omit=dev` to strip devDependencies from the final image

Both stacks expose **port 5173** for the frontend and **port 3000** for the backend.

> **Why `vite preview` and not a real web server?**
> `vite preview` is a lightweight static server built into Vite, good enough for local testing of the production build. It is not intended for a real production deployment.

---

## The WASM Build

The chess engine (`chess-engine/`) is written in Rust and compiled to WebAssembly **inside Stage 1 of the frontend Dockerfile**, not as a separate service. This keeps the runtime image lean (no Rust toolchain at runtime) and avoids Docker Compose orchestration complexity.

Because the Dockerfile needs access to `chess-engine/` which lives outside `frontend/`, the **build context for the frontend service is the repo root (`.`)**, not `./frontend`. Teammates should not change this.

```
# Dockerfile — wasm-builder stage (shared by dev and prod)
COPY chess-engine/ .                             # copy Rust source
RUN --mount=type=cache,target=/app/target \
    --mount=type=cache,target=/usr/local/cargo/registry \
    cargo build --release --target wasm32-unknown-unknown \
    && cp target/wasm32-unknown-unknown/release/chess_engine.wasm .
RUN wasm-bindgen chess_engine.wasm --out-dir pkg --target web

# Dockerfile — node-base stage
COPY --from=wasm-builder /app/pkg ./src/wasm/ # copy compiled artefacts
```

The generated files (`chess_engine.js`, `chess_engine_bg.wasm`, `chess_engine.d.ts`) land in `frontend/src/wasm/` inside the image and are imported by the web worker at runtime.

**Incremental builds** — `target/` and the cargo registry live in a BuildKit cache mount, so cargo only recompiles what changed (editing the bot rebuilds in seconds, not from scratch). The cache mount is *not* cleared by `--no-cache`; `make nuke-hard` (which runs `docker builder prune`) is the real hard reset.

**One Dockerfile, two targets** — `frontend/Dockerfile` shares `wasm-builder` and `node-base`, then splits into `dev` (Vite hot reload) and `prod` (`vite build` + preview). Compose selects the target, same pattern as `backend/Dockerfile`.

**Image naming** — both compose files set explicit image names (`ft_transcendence-frontend` / `ft_transcendence-frontend-prod`). Without this, Docker generates the same tag for both and whichever was built last wins, causing the wrong server mode (dev vs preview) to run.

**wasm-bindgen version** — pinned to `0.2.122` in `frontend/Dockerfile`, matching `chess-engine/Cargo.lock`. If you bump `wasm-bindgen` in `Cargo.toml`:
```bash
cargo update -p wasm-bindgen   # updates Cargo.lock
# then update the Dockerfile:
# RUN cargo install wasm-bindgen-cli --version <new-version>
```

---

## WASM Volume — kept fresh automatically

In dev, `/app/src/wasm` is a **named volume** (`frontend_wasm`). Docker seeds a named volume from the image only on first creation and reuses it afterwards — even after `--build` — so it used to serve a stale bot.

The `dev` stage now handles this: it keeps a copy of the freshly built WASM at `/opt/wasm` and re-copies it into `src/wasm/` on every container start. So `make dev` always serves the current bot; you no longer need `make dev-re` after touching `chess-engine/`.
