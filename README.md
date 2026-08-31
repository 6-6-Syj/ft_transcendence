*This project has been created as part of the 42 curriculum by jmagand, mchemari, mvachon, oelleaum & pibreiss.*

<p align="center">
  <img src="frontend/public/favicon.png" alt="Blindspot logo" width="120"/>
</p>

# Blindspot

> A real-time, 3D online chess platform — built by team **Beyond the Board**.

## Description

**Blindspot** is a web application where players face each other in a fully 3D game of chess, rendered in the browser with Babylon.js. Beyond casual play, it offers a challenging **AI opponent** powered by a custom chess engine written in Rust and compiled to WebAssembly, so it runs directly in the player's browser.

**Key features:**

- ♟️ **3D chessboard** rendered with Babylon.js, with animated moves and interactive controls
- 🌐 **Online play between remote players** in real time over WebSockets, with reconnection handling and disconnect grace periods
- 🤖 **AI opponent** — a Minimax engine (Rust/WASM) running client-side in a Web Worker
- 🔐 **Secure accounts** — email/password sign-up with hashed & salted passwords and email verification, plus **Google OAuth 2.0** sign-in
- 👥 **Social features** — friends list with online status, direct messaging with block support, and public profiles

## Instructions

### Prerequisites

- **Docker** and **Docker Compose** (v2, the `docker compose` plugin)
- **GNU Make**
- **OpenSSL** (used to generate the self-signed TLS certificates)

No local Node.js or Rust toolchain is required: the frontend, backend and the Rust/WASM chess engine are all built inside containers.

### Configuration

1. Clone the repository into an empty folder:
   ```bash
   git clone <repository-url> blindspot && cd blindspot
   ```
2. Create your environment file from the provided template and fill in the values:
   ```bash
   cp .env.example .env
   ```
   The `.env` file is git-ignored and must define, among others:
   - **Database** — `DATABASE_URL`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`
   - **JWT** — `JWT_SECRET`, `JWT_REFRESH_SECRET` (generate with `openssl rand -base64 32`), plus their expirations
   - **URLs / CORS** — `FRONTEND_URL_PROD`, `CORS_ORIGIN`
   - **Mail** — `MAIL_TRANSPORT`, `MAIL_FROM`, `RESEND_API_KEY` (for account-verification emails)
   - **Google OAuth** — `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL_PROD`

### Run

Build and start the whole stack (database, backend, and Nginx serving the frontend over HTTPS) with a single command:

```bash
make
```

The application is then available at **https://localhost:8443**.

> **First build is slow.** The very first `make` compiles the Rust chess engine to WebAssembly from scratch, which can take around **10 minutes** depending on your machine. Subsequent builds are cached and much faster.

> The TLS certificate is self-signed, so your browser will show a security warning on first visit — this is expected in a local setup; accept it to continue.

Useful commands:

| Command | Action |
| --- | --- |
| `make` | Build and start the production stack |
| `make down` | Stop the stack (database volume kept) |
| `make re` | Rebuild and restart without losing data |
| `make logs` | Follow the containers' logs |
| `make fclean` | Stop and remove containers, volumes and images |

## Resources

### References

**Backend**
- [NestJS documentation](https://docs.nestjs.com/)
- [Prisma ORM documentation](https://www.prisma.io/docs)
- [Passport.js](https://www.passportjs.org/) — JWT & Google OAuth 2.0 strategies
- [Socket.IO documentation](https://socket.io/docs/v4/)
- [PostgreSQL documentation](https://www.postgresql.org/docs/)

**Frontend**
- [React documentation](https://react.dev/)
- [Vite guide](https://vite.dev/guide/)
- [Tailwind CSS documentation](https://tailwindcss.com/docs)
- [Babylon.js documentation](https://doc.babylonjs.com/)
- [MDN — Using Web Workers](https://developer.mozilla.org/fr/docs/Web/API/Web_Workers_API/Using_web_workers)

**Chess engine (Rust / WASM)**
- [The Rust Programming Language](https://doc.rust-lang.org/book/)
- [The Rust and WebAssembly book](https://rustwasm.github.io/book/)
- [`wasm-bindgen` guide](https://rustwasm.github.io/docs/wasm-bindgen/)
- [Chess Programming Wiki](https://www.chessprogramming.org/) — reference for the engine's algorithmics (Minimax, alpha-beta pruning, transposition tables, board representation)
- [Algorithms Explained – Minimax and alpha-beta pruning (video)](https://www.youtube.com/watch?v=l-hh51ncgDI)

**Chess game**
- [Official rules of chess — Fédération Française des Échecs (PDF)](http://www.echecs.asso.fr/reglements/presentationregles.pdf)
- [FEN](https://www.chessprogramming.org/Forsyth-Edwards_Notation) & [UCI](https://www.chessprogramming.org/UCI) notations

**Infrastructure**
- [Docker & Docker Compose documentation](https://docs.docker.com/)
- [NGINX documentation](https://nginx.org/en/docs/)

### Use of AI

We used AI as a **technical partner** throughout the project. Concretely, it helped us:

- **Debug and understand code** — investigating errors and explaining unfamiliar behaviour across NestJS, React, Prisma and the Rust engine.
- **Learn new technologies** — acting as a tutor while we ramped up on stacks that were new to us (NestJS, Babylon.js, WebAssembly, Docker).
- **Generate boilerplate** — scaffolding DTOs, configuration, tests and CI workflows, which we then reviewed and adapted.
- **Write documentation** — supporting the drafting of our technical docs, meeting reports and this README.

Throughout, we kept the **intellectual lead** on the project: AI improved our efficiency and the quality of our work, but every design decision was made and defended by the team, and each of us is able to deep-dive any part of the project without it.

## Team Information

All five members are **Developers** on the project. So that no one was *only* a developer, we deliberately looked for two extra roles to complement the three core ones — giving every member a distinct responsibility on top of writing code. The roles below are these additional responsibilities.

| Member | Role(s) | Responsibilities |
| --- | --- | --- |
| **oelleaum** | Product Owner | Owns the product vision, maintains the backlog and prioritises features. |
| **jmagand** | Project Manager / Scrum Master | Coordinates the team, runs the meetings, tracks deadlines and manages blockers. |
| **mvachon** | Technical Lead / Architect | Drives the technical architecture and stack decisions, and safeguards code quality. |
| **pibreiss** | Developer — QA (side role) | Focuses on testing and overall quality of the deliverables. |
| **mchemari** | Developer — Happiness Manager (side role) | Looks after team cohesion and morale. |

## Project Management

**How we organised the work.** We started by dividing the project into modules, each member taking one or more modules in ownership and building them end to end. From there the collaboration grew organically: wherever modules overlapped or shared a boundary (the game, user management, WebSockets, user interaction), we progressively worked together on those seams rather than in isolation. We held a **weekly sync meeting** (Wednesdays), complemented by full-day working sessions on campus, to align on progress and unblock each other.

**Tools.**
- **Jira** — overall project progress and module breakdown.
- **GitHub Issues** — finer-grained, micro-level tasks, used on their own or to complement Jira.
- **GitHub Pull Requests** — code review before merging (see below).
- **Meeting reports** — written up and versioned in `docs/Meetings report/`.

**Code review.** Our pull-request workflow matured alongside the project:
- **Early on** — PRs merged the `dev-back` and `dev-front` integration branches into `dev`.
- **As the team ramped up** — we adopted the workflow recommended by the subject: **Product Owner** and **Architect** reviewed every PR toward dev-front and dev-back.
- **Final stretch** — with changes increasingly spanning several members' work, we opened approvals to the whole team to avoid a review bottleneck; by then everyone was used to reviewing thoughtfully, keeping merges fast and safe.

**Communication.** **Discord** was a central resource for the team: sharing documents, working remotely, and organising our discussions and team sessions.

## Technical Stack

### Frontend

| Technology | Role |
| --- | --- |
| **React** (+ Vite) | UI framework and build tool |
| **react-router-dom** | Client-side routing and navigation |
| **Tailwind CSS** | Styling solution |
| **Babylon.js** | 3D rendering of the chessboard |
| **Socket.IO client** | Real-time communication with the backend |
| **Web Worker + WASM** | Runs the Rust chess engine off the main thread |

We chose **React** to build a dynamic Single Page Application (SPA), leveraging its component model and rich ecosystem, paired with **Vite** for a fast dev server and build. **Tailwind CSS** gives us a consistent, utility-first styling system without maintaining large custom stylesheets. **Babylon.js** is a mature, well-documented 3D engine, which made it the natural choice for rendering an interactive 3D board in the browser.

### Backend

| Technology | Role |
| --- | --- |
| **NestJS** | Application framework (REST + WebSocket gateway) |
| **Prisma** | ORM and database migrations |
| **Socket.IO** | Real-time game and presence events |
| **Passport** (JWT + Google OAuth 2.0) | Authentication |
| **bcryptjs** | Password hashing and salting |
| **Nodemailer / Resend** | Account-verification emails |

We chose **NestJS** over lighter alternatives (Fastify, Hono) for its opinionated, modular architecture, first-class TypeScript support, dependency injection and built-in WebSocket and validation support — all valuable for a five-person team working in parallel.

### Database

We use **PostgreSQL**, a robust relational database that fits our strongly related data (users, games, friendships, messages) and its integrity constraints. **Prisma** sits on top as a type-safe ORM, giving us schema-driven migrations and queries checked at compile time.

### Chess engine

The AI opponent and move logic are written in **Rust** and compiled to **WebAssembly** (via `wasm-bindgen`). Rust gives us the raw performance needed for the Minimax search, and running it as WASM in a Web Worker keeps the UI responsive and offloads the computation to the client.

### Infrastructure

The whole stack is containerised with **Docker Compose**. **NGINX** serves the frontend and acts as a reverse proxy, terminating **HTTPS** with self-signed certificates for local deployment. Continuous integration runs on **GitHub Actions**.

## Database Schema

The database is a **PostgreSQL** instance managed through Prisma. It is centred on the `User` table, which relates to games, authentication tokens, friendships and messages.

```mermaid
erDiagram
    User ||--o{ Game : "plays as white"
    User ||--o{ Game : "plays as black"
    User ||--o{ RefreshToken : has
    User ||--o{ VerificationToken : has
    User ||--o{ Friendship : "is part of"
    User ||--o{ Message : "sends / receives"
    User ||--o{ Block : "blocks / blocked by"

    User {
        int id PK
        string username UK
        string email UK
        string pendingEmail "nullable"
        string passwordHash "nullable"
        string googleId UK "nullable"
        boolean emailVerified
        string avatarUrl
        Status status "ONLINE / OFFLINE"
        Activity activity "AVAILABLE / IN_QUEUE / IN_GAME"
        datetime createdAt
    }

    Game {
        int id PK
        int whiteId FK
        int blackId FK
        GameResult result "ONGOING / WHITE_WIN / BLACK_WIN / DRAW"
        string_array fen "board history"
        string_array moves "UCI moves"
        int initialTimeSecs
        int incrementMs
        int whiteTimeMs
        int blackTimeMs
        Color activeColor
        datetime turnStartedAt
        GameStatus status "PENDING / ACTIVE / WHITE_DISCONNECTED / BLACK_DISCONNECTED / ABANDONED / FINISHED"
        int gracePeriodSecs
        datetime whiteDisconnectedAt "nullable"
        datetime blackDisconnectedAt "nullable"
        datetime forfeitAt "nullable"
        datetime createdAt
        datetime updatedAt
    }

    RefreshToken {
        int id PK
        string tokenHash UK
        int userId FK
        datetime createdAt
        datetime expiresAt
    }

    VerificationToken {
        int id PK
        TokenType type "ACCOUNT_VALIDATION / PASSWORD_RESET / EMAIL_CHANGE"
        string tokenHash UK
        int userId FK
        datetime expiresAt
    }

    Friendship {
        int id PK
        int friend1Id FK
        int friend2Id FK
        int requesterId FK
        int receiverId FK
        string status "pending / accepted"
    }

    Message {
        int id PK
        int senderId FK
        int recipientId FK
        string content
        datetime createdAt
        datetime readAt "nullable"
    }

    Block {
        int blockerId PK,FK
        int blockedId PK,FK
        datetime createdAt
    }
```

**Tables**

- **User** — accounts and presence. Passwords are stored hashed and salted (`passwordHash`); `googleId` backs OAuth sign-in; `pendingEmail` holds an unconfirmed new address while an email change is in progress. `status` and `activity` track online presence and matchmaking state.
- **Game** — one row per chess game between two users. The full board history is kept as an array of `fen` strings and the moves as UCI strings; `incrementMs`/`turnStartedAt` drive the per-move clock, and `gracePeriodSecs`/`whiteDisconnectedAt`/`blackDisconnectedAt`/`forfeitAt` drive reconnection and forfeit handling.
- **RefreshToken** / **VerificationToken** — hashed, expiring tokens for session refresh and for account validation, password reset, and email change.
- **Friendship** — friendship links with a `pending` / `accepted` status; a uniqueness constraint on the pair prevents duplicates.
- **Message** — direct messages between two users, with a `readAt` marker.
- **Block** — user-to-user blocks, keyed on the (blocker, blocked) pair so the same block cannot be created twice.

## Modules

**Why these modules.** The selection follows one product decision: a chess platform that is genuinely pleasant to play, alone or against someone. The **web-based game (4)** is the premise — chess gives real rule complexity, not a formality. Playing alone requires an **AI opponent (11)** worth a game, hence a Minimax engine in Rust/WASM running on the player's machine at native-like speed, at no cost to our server. Playing against someone requires **remote players (9)**, credible only on top of **real-time features (5)** — without WebSockets there is no live board, no clocks and no reconnection handling. **3D graphics (10)** makes the board worth looking at, and is why the engine had to run in a Web Worker: rendering and search compete for the main thread.

Around the game: **user management & auth (2)** makes a player persistent (account, profile, history), **Google OAuth (3)** removes the friction of yet another password, **user interaction (6)** turns a lobby of strangers into friends, presence and messages, **advanced chat (7)** adds blocking — the minimum any platform hosting user-to-user messaging owes its users — and the **notification system (8)** makes all of it legible: an invitation nobody sees is worthless. Finally, three engineering choices: **Prisma (1)** for one typed schema and versioned migrations with five people touching the database, **NestJS (13)** for a module/service/controller structure that kept parallel work from colliding, **React (12)** for an SPA whose client-side routing lets the 3D scene survive navigation instead of being rebuilt on every page change.

| # | Module | Type | Pts | Contributor(s) |
| --- | --- | --- | --- | --- |
| 1 | ORM (Prisma) | Minor | 1 | oelleaum |
| 2 | Standard user management & authentication | Major | 2 | jmagand, oelleaum, mchemari |
| 3 | Remote authentication (OAuth 2.0) | Minor | 1 | mvachon |
| 4 | Web-based game | Major | 2 | Whole team |
| 5 | Real-time features (WebSockets) | Major | 2 | pibreiss, jmagand |
| 6 | User interaction (chat, profile, friends) | Major | 2 | mchemari, jmagand |
| 7 | Advanced chat features | Minor | 1 | mchemari, jmagand |
| 8 | A complete notification system | Minor | 1 | mchemari, jmagand |
| 9 | Remote players | Major | 2 | pibreiss |
| 10 | 3D graphics (Babylon.js) | Major | 2 | mvachon |
| 11 | AI opponent | Major | 2 | oelleaum |
| 12 | Frontend framework | Minor | 1 | mchemari |
| 13 | Backend framework | Minor | 1 | jmagand |
| | **Subtotal** | | **20** | |

1. **ORM (Prisma)** — All database access goes through Prisma, giving us type-safe queries and schema-driven migrations. *Implemented by oelleaum.*

2. **Standard user management & authentication** — Sign-up and login with email/password (hashed and salted with bcrypt) and email verification, editable profiles, avatar upload with a default avatar, a friends system with online status, and per-user profile pages. *Implemented by jmagand, oelleaum and mchemari.*

3. **Remote authentication (OAuth 2.0)** — Sign-in with Google via OAuth 2.0 (Passport strategy). *Implemented by mvachon.*

4. **Web-based game** — The core of the project: a complete, playable game of chess with full rules, legal-move validation, check/checkmate/draw detection and win/loss conditions. Move legality validated by the backend. *Implemented by the whole team.*

5. **Real-time features (WebSockets)** — Live gameplay, presence and matchmaking over Socket.IO: moves and clocks are broadcast in real time, and connection/disconnection is handled gracefully (grace period, reconnection). *Implemented by pibreiss and jmagand.*

6. **User interaction** — A direct-message chat between users, user profiles, and a friends system (add/remove, friends list). *Implemented by mchemari and jmagand.*

7. **Advanced chat features** — Extends the basic chat with the ability to block users, and access to user profiles from the chat interface. *Implemented by mchemari and jmagand.*

8. **Notification system** — A complete notification system for all creation, update, and deletion actions. It utilizes a custom showToast utility to display pop-up notifications. *Implemented by jmagand and mchemari.*

9. **Remote players** — Two players on separate machines play the same game in real time, with latency handling, disconnection management and reconnection logic. *Implemented by pibreiss.*

10. **3D graphics (Babylon.js)** — The board and pieces are rendered as an interactive 3D scene with animated moves, using the Babylon.js engine. *Implemented by mvachon.*

11. **AI opponent** — A challenging computer opponent built on a custom Minimax engine (Rust/WASM). It plays legal, competent chess and can win, without relying on the game logic being trivialised. *Implemented by oelleaum.*

12. **Frontend framework** — The frontend is built as a dynamic Single Page Application (SPA) using React (qualifying as a framework for this project). It leverages a modular, component-based architecture to manage UI states - with react-router-dom for client-side routing and Tailwind CSS for responsive design. *Implemented by mchemari.*

13. **Backend framework** — The backend is built with NestJS. *Implemented by jmagand.*

> **Module dependencies.** All gaming modules (AI opponent, remote players) and the 3D module build on the web-based game, and the advanced chat features build on the basic chat from the user-interaction module — all dependencies are satisfied.

## Features List

| Feature | Description | Contributor(s) |
| --- | --- | --- |
| Email/password sign-up | Registration with server-side validation, hashed & salted passwords and email verification | jmagand, oelleaum |
| Login & sessions | Login with JWT access + refresh tokens | jmagand |
| Google sign-in | OAuth 2.0 authentication via Google | mvachon |
| Password reset | Email-based password reset flow | jmagand |
| Profile management | View and edit profile, avatar upload with default avatar | jmagand, oelleaum |
| Friends system | Send/accept friend requests, friends list, online status | mchemari, jmagand |
| Direct messaging | Real-time private chat between users | mchemari, jmagand |
| Block users | Block/unblock and access profiles from the chat | mchemari, jmagand |
| 3D chessboard | Interactive 3D board and pieces with animated moves | mvachon |
| Chess rules & validation | Legal-move generation, check/checkmate/draw detection | pibreiss |
| Game clocks | Per-player timers with time-out handling | pibreiss |
| Play vs AI | Local game against the Rust/WASM Minimax engine | oelleaum |
| Play vs remote player | Online real-time game with matchmaking and reconnection | pibreiss, jmagand |
| Presence | Online status | pibreiss, jmagand |
| Game history | Board and move history stored per game (FEN / UCI) | Whole team |
| Game replay | Replay a finished game move by move | pibreiss |
| Move hint | On-demand best-move suggestion from the engine | oelleaum |
| Fullscreen mode | Fullscreen 3D game view | oelleaum |
| Single-command deploy | Dockerised stack behind NGINX over HTTPS, launched with `make` | oelleaum, mvachon |

## Individual Contributions

### oelleaum — Product Owner
As **Product Owner**, oelleaum owned the product backlog and priorities and, together with the Technical Lead, acted as a central support point for the team — onboarding members and helping them move the project forward as a whole. He laid the foundations of the stack (**Docker**) and of the database (**Prisma**), and remained the go-to reference for every member whenever they needed the database.

On the engineering side, he designed and implemented the **Minimax AI engine** (Rust/WASM) and its integration as a **Web Worker**, added the **move-hint** feature, and drove — with the Technical Lead — the client-side parallelisation and transposition-table optimisation. He also contributed where needed across the app (fullscreen mode, timer design, authentication).

**Challenges:**
- **Client-side parallelisation.** The bot and the hint feature first ran in two separate Web Workers; he consolidated them into a single worker so both could share the same transposition table, then optimised performance and tuned the engine's level for a more human, accessible opponent.
- **Making migrations effortless.** He iterated several times with the PM to automate Prisma migrations so they became natural and frictionless for every member of the team.
- **Scoping GDPR out.** He prototyped GDPR compliance, but weighed against the deployment requirements, the fine-grained email handling it implied, and the constraints it would have imposed on everyone's database work, he made the deliberate call to prioritise quality-of-life and gameplay features more central to the project.
- **Product ownership.** Estimating the effort of each module to balance the team's workload, spotting overlaps between modules, and coordinating with the PM to clear blockers and keep everyone moving smoothly — including prioritising, and sometimes dropping or reworking, features and modules.

### jmagand — Project Manager / Scrum Master

As **Project Manager / Scrum Master**, jmagand coordinated the team's organisation, planning and delivery process throughout the project. He facilitated communication between modules, tracked progress and dependencies, and ensured that development remained aligned with project objectives and deadlines. He helped the team maintain momentum while balancing feature delivery with overall stability.

On the engineering side, he built the foundations of the **NestJS backend**, including the project's architecture and core services. He implemented the **authentication system** (JWT access tokens, refresh sessions and security flows), contributed to the **WebSocket infrastructure**, and developed much of the **social layer**, including user interactions (friends, invitations, chat) and the **advanced chat system**. He also helped shape the real-time communication architecture used across the application.

**Challenges:**

* **Coordinating development across multiple modules.** As Project Manager and Scrum Master, he had to manage dependencies between frontend, backend, gameplay and infrastructure workstreams while keeping development moving forward. Defining API contracts early allowed frontend and backend development to progress in parallel, reducing blockers and helping the team maintain a consistent delivery pace throughout the project.
* **Designing a secure authentication architecture.** Building the authentication system required balancing security best practices with usability. He implemented JWT access tokens alongside HttpOnly refresh cookies, refresh-token rotation and database-backed revocation mechanisms while preserving a seamless user experience across reconnects and multiple devices.
* **Managing complex real-time social interactions.** Features such as friendships, game invitations, blocking and chat introduced numerous edge cases and race conditions. He designed the event flows so actions such as cancelling invitations, blocking users or removing friends remained consistent across all connected clients, ensuring that every participant observed the same state in real time.
* **Bridging REST APIs and WebSockets.** Maintaining a coherent experience between traditional HTTP endpoints and real-time communication channels required careful architectural decisions. He coordinated the interaction between REST services and WebSocket gateways so that presence information, invitations, chat messages and read receipts remained synchronized, even through disconnects, reconnects and page refreshes.
* **Balancing feature scope and project stability.** Throughout the project, he continuously evaluated priorities between delivering advanced features and preserving a reliable backend foundation. This involved monitoring team velocity, identifying risks early, re-prioritising work when necessary, and ensuring that the final release remained both feature-rich and stable.


### mvachon — Technical Lead / Architect
As **Technical Lead / Architect**, mvachon drove the technical architecture and stack decisions and safeguarded code quality, acting — alongside the Product Owner — as a support point the team could turn to on technical questions.

On the engineering side, he owned the **3D rendering with Babylon.js**: the interactive board and its **GLB piece models**, the animated moves and captures, the orbital camera (with a recenter animation and a 2D top-down fallback on smaller screens), the click-to-move interaction, and the visual game states — check highlight, pawn-promotion overlay and the checkmate cinematic. He also implemented **Google OAuth 2.0** sign-in (Passport strategy), including linking a Google login to an existing account and generating unique usernames. Beyond his modules, he contributed where needed across the app — the game UI and controls, and part of the deployment stack (NGINX / HTTPS).

**Challenges:**
- **Rendering an interactive 3D board that stays usable everywhere.** Building the full chess scene in Babylon.js — meshes, materials, GLB models, per-piece scaling, animations and a controllable camera — while keeping it playable on small screens. He addressed the latter with a second, orthographic **2D top-down view** using flat sprites, auto-selected below a screen-size threshold so the game remains readable and clickable on mobile.
- **Optimising the 3D assets for fast loading.** A full 3D scene (board, tavern environment and six piece models in GLB) meant heavy files that slowed the initial load. He worked the assets down — stripping geometry that is never visible in-scene, trimming polygon counts and lightening the heaviest meshes (e.g. the tavern) — to shrink the payload the browser has to download and parse, cutting the scene's startup time without a visible loss of quality.
- **Keeping two boards in sync in real time.** Making the 3D board reflect a live game shared over WebSockets: rendering only server-validated moves, rebuilding the board from a FEN position on reconnect (F5), rewinding it on takeback, and handling the socket-listener attach races that come with it — so both players always see the same position.
- **Getting Google OAuth to work across LAN machines.** Google's console rejects raw IP addresses as authorised redirect URIs, so the OAuth flow broke as soon as the app was served from a LAN IP instead of `localhost`. He solved it with a `nip.io` wildcard DNS host (e.g. `10.13.12.4.nip.io`, which resolves back to the LAN IP but is a hostname Google accepts), a single same-origin entry point on `:8443` behind NGINX so only one callback URL needs whitelisting, and a self-signed certificate whose SAN carries both the `nip.io` hostname and the embedded IP — so HTTPS and the OAuth redirect stay valid whether the app is reached by name or by IP.

### mchemari — Developer (Happiness Manager)

As **Happiness Manager**, mchemari looked after team cohesion and morale alongside the day-to-day engineering work, helping keep friction low through the long shared working sessions.

On the engineering side, they built the React frontend foundations, routing with react-router-dom, the public/private route guards, and the AuthContext/SocketContext session and socket layers, then the social layer end to end: the friends system (requests, accept/reject, online status), direct-message chat (REST history plus live Socket.IO messages), and the advanced chat features (block/unblock, opening a profile from a conversation,  typing indicators, read receipts). They later refactored both ChatSection and FriendSection into dedicated hooks (useChat, useFriend) to pull state, API calls and socket wiring out of the components.

Challenges:
- **Resolving a race condition related to React's StrictMode.** React StrictMode double-invokes effects in dev, so the initial session bootstrap (`/auth/refresh` on load) fired twice and could race. I fixed it by deduplicating concurrent refresh calls behind a single shared in-flight promise in AuthContext, so only one `/auth/refresh` request is ever outstanding no matter how many effects trigger it.

- **Migrating auth off localStorage.** The first auth implementation stored the **access token** in localStorage and read it back on every request : an XSS-exposed pattern. I reworked the client auth path end to end (`api/auth.ts`, `AuthContext`, `SocketContext`, `ProfilePage`) to keep the **refresh token** in an httpOnly cookie and thread the **access token** through React context/props instead, touching every call site that had grown a dependency on the old storage.

- **A socket that existed but didn't trigger renders.** SocketContext held the Socket.IO instance in a **useRef** to avoid recreating it on every render, but that meant components consuming the socket via context never re-rendered when it connected or disconnected : refs don't propagate changes. I mirrored the ref into **useState** so the context value updates and consumers correctly react to connect/disconnect.

- **Keeping the social layer readable as it grew.** Chat and friends state, **REST calls**, **WebSocket listeners**, local UI state, all ended up interleaved inside ChatSection/FriendSection, and each new feature (typing indicators, read receipts, blocking) added another branch. I extracted the logic into `useChat`/`useFriend` hooks, separating socket/API plumbing from the JSX so new features could land without re-reading the whole component.

### pibreiss — Developer (QA)
As **QA**, pibreiss focused on testing and the overall quality of the deliverables alongside the engineering work.

Implemented the **remote-players** module and contributed to the **real-time WebSocket** layer, matchmaking, move synchronisation, latency and reconnection handling. Also built the **game clocks**, the **game replay** feature, and the backend's **move validation**, the authoritative, in-house chess rules engine that checks every move, including the bot's, before it is ever applied.

**Challenges:**
- **Distinguishing a real disconnection from a network blip.** The grace period logic had to avoid abandoning a game on a brief hiccup (page refresh, wifi drop) while still reliably detecting a genuine abandon. He tuned the reconnection window and the disconnect/reconnect event flow so a player only loses the game after the grace period truly expires, not on every dropped socket.
- **Rendering a replay without a live game.** The replay page reused the same Babylon scene as the live board, but `useChessGame` was built around an active socket-driven game (live moves, timers, a connected opponent), not a static move history. Reusing it as-is for replay caused conflicts at mount. He had to adapt the flow so the 3D scene could initialise and step through a stored FEN/UCI history without depending on the live-game socket wiring.
- **Getting the special chess rules right.** Castling, en passant and promotion each break the general "piece moves along a path" model the rest of the validator relies on: castling depends on the king and rook never having moved and the squares between them being safe, en passant only applies for one move right after the opponent's two-square pawn push, and promotion needs its own follow-up choice from the player. He implemented each as an explicit exception on top of the base move validation, tested with dedicated cases in `validation.spec.ts`.
- **Keeping game state consistent across every move.** `game-manager.ts` has to track the live board, the FEN/UCI history and whose turn it is on every single move, human or bot, without drifting from what's persisted in the `Game` row. He kept that in-memory state as the single point of truth for a move's legality, so the validator never re-derives it from Prisma mid-check and never disagrees with what ends up saved.
