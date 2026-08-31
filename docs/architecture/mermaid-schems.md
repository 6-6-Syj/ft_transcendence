# Mermaid diagrams — ft_transcendence (Chess)

## 1. Overall architecture

```mermaid
graph TB
    subgraph Browser["🌐 Browser"]
        subgraph React["React App (Vite + Tailwind)"]
            UI["UI Components\n(menus, score, timer)"]
            GameCtx["Game Context\n(local state)"]
            SocketClient["Socket.io Client"]
            Worker["Web Worker"]
            subgraph Worker
                WASM["chess-engine\n(Rust/Minimax)"]
            end
        end
        subgraph Canvas["Canvas 3D"]
            Babylon["Babylon.js\n(rendering, animations)"]
        end
    end

    subgraph Server["🖥️ Backend (NestJS)"]
        Gateway["WebSocket Gateway\n(Socket.io)"]
        GameSvc["Game Service\n(move validation, state)"]
        AuthSvc["Auth Service\n(JWT)"]
        REST["REST Controllers\n(HTTP)"]
        Prisma["Prisma ORM"]
    end

    subgraph DB["🗄️ Database (PostgreSQL)"]
        Users["User"]
        Games["Game\n(fen[] / moves[])"]
        Tokens["RefreshToken\nVerificationToken"]
        Social["Friendship\nMessage · Block"]
    end

    UI <--> GameCtx
    GameCtx <--> SocketClient
    GameCtx <--> Worker
    GameCtx --> Babylon
    SocketClient <-->|"WebSocket"| Gateway
    REST <-->|"HTTP/REST"| AuthSvc
    Gateway --> GameSvc
    GameSvc --> Prisma
    Prisma --> Users & Games & Tokens & Social
```

---

## 2. Move flow — Human player (PvP)

```mermaid
sequenceDiagram
    actor Player
    participant Babylon as Babylon.js
    participant React as React (GameCtx)
    participant WS as Socket.io Client
    participant NestWS as NestJS Gateway
    participant GameSvc as Game Service
    participant DB as Prisma / DB

    Player->>Babylon: Click on a piece / square
    Babylon->>React: onMove(from, to)
    React->>WS: emit("move", { gameId, from, to, fen })
    WS->>NestWS: move event
    NestWS->>GameSvc: validateMove(gameId, move)
    GameSvc->>GameSvc: validate the move\n(in-house TS validator, validation-moove/)
    alt Valid move
        GameSvc->>DB: append fen[] / moves[]
        GameSvc-->>NestWS: { ok, newFen, nextTurn }
        NestWS-->>WS: broadcast("board_update", newFen)
        WS-->>React: update state
        React-->>Babylon: renderPosition(newFen)
    else Invalid move
        NestWS-->>WS: emit("move_rejected", reason)
        WS-->>React: rollback UI
    end
```

---

## 3. Move flow — AI bot (WASM Minimax)

```mermaid
sequenceDiagram
    participant NestWS as NestJS Gateway
    participant React as React (GameCtx)
    participant Worker as Web Worker
    participant WASM as chess-engine (Rust)

    NestWS-->>React: board_update(fen)\nit's the bot's turn
    React->>Worker: postMessage({ fen, budgetMs, maxDepth })
    Note over Worker,WASM: Separate thread,\ndoesn't block the UI
    Worker->>WASM: find_best_move(fen, budgetMs, maxDepth)
    WASM-->>Worker: "e2e4" (UCI move, string)
    Worker-->>React: onmessage({ move })
    React->>React: emit("move", { move, fen })
    Note over React: Same flow as a human player\n→ validated server-side
```

---

## 4. Data model (Prisma)

```mermaid
erDiagram
    USER {
        int id PK
        string username
        string email
        string passwordHash "nullable (Google OAuth accounts)"
        string googleId "nullable"
        bool emailVerified
        string avatarUrl
        enum status "ONLINE|OFFLINE"
        enum activity "AVAILABLE|IN_QUEUE|IN_GAME"
    }
    GAME {
        int id PK
        int whiteId FK
        int blackId FK
        enum result "ONGOING|WHITE_WIN|BLACK_WIN|DRAW"
        stringarray fen "one FEN per half-move (full replay)"
        stringarray moves "one UCI move per half-move"
        enum status "ACTIVE|*_DISCONNECTED|ABANDONED|FINISHED"
    }
    REFRESHTOKEN {
        int id PK
        string tokenHash "we store the HASH, never the token"
        int userId FK
        datetime expiresAt
    }
    VERIFICATIONTOKEN {
        enum type "ACCOUNT_VALIDATION|PASSWORD_RESET"
        string tokenHash
        datetime expiresAt
        int userId FK
    }
    FRIENDSHIP {
        int friend1Id FK
        int friend2Id FK
        int requesterId FK
        string status "pending|accepted"
    }
    MESSAGE {
        int senderId FK
        int recipientId FK
        string content
        datetime readAt "null while unread"
    }
    BLOCK {
        int blockerId FK
        int blockedId FK
    }

    USER ||--o{ GAME : "plays (white/black)"
    USER ||--o{ REFRESHTOKEN : "owns"
    USER ||--o{ VERIFICATIONTOKEN : "owns"
    USER ||--o{ FRIENDSHIP : "friend"
    USER ||--o{ MESSAGE : "sends/receives"
    USER ||--o{ BLOCK : "blocks"
```

---

## 5. Babylon ↔ WASM ↔ Server communication

```mermaid
graph LR
    subgraph MainThread["Main Thread (React)"]
        Bab["Babylon.js\n(3D rendering)"]
        State["Game State\n(current FEN)"]
        WS["Socket.io\n(↔ server)"]
    end

    subgraph WorkerThread["Web Worker Thread"]
        WASM["chess-engine\n(Rust Minimax)"]
    end

    Bab -->|"click event\n(from, to)"| State
    State -->|"postMessage(fen, budgetMs, maxDepth)"| WASM
    WASM -->|"onmessage(uci move)"| State
    State -->|"emit move"| WS
    WS -->|"board_update(newFen)"| State
    State -->|"renderFen()"| Bab
```
