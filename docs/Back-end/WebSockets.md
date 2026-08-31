# WebSocket Logging & Event Tracing

## Purpose

This document defines how WebSocket events are traced end-to-end across the system using a **single `connectionId` + optional `eventId`**, allowing debugging of real-time flows without coupling business logic to logging.

The goal is to make every socket event traceable from:

* client emit
* gateway receive
* service processing
* broadcast response

## Core Idea

Unlike HTTP (request/response), WebSockets are **persistent connections**.

So instead of a `requestId`, we use:

* `connectionId` → identifies the socket session
* `eventId` → identifies a single emitted action (optional but recommended)

## Connection Lifecycle

### 1. Connection established

When a client connects:

* a `connectionId` is generated
* attached to the socket instance
* stored in AsyncLocalStorage-like context

```text
[WS] CONNECT     conn_a1b2c3d4 userId=42
```

### 2. Event emission (client → server)

Every emitted event carries:

```ts id="ws1"
{
  event: "move.play",
  payload: {...},
  meta: {
    eventId: "evt_12345678" // optional but strongly recommended
  }
}
```

If missing, the backend generates it.

### 3. Gateway interception

The Gateway logs:

```text id="ws2"
[WS] --> [conn_a1b2c3d4] evt_12345678 move.play
```

### 4. Service layer processing

Services retrieve `connectionId` + `eventId` from context:

```text id="ws3"
[GameService] [conn_a1b2c3d4] evt_12345678 validating move e2e4
```

### 5. Response emission

Server emits response:

```text id="ws4"
[WS] <-- [conn_a1b2c3d4] evt_12345678 move.validated
```

## File Structure

```text
src/common/ws/
├── context/
│   └── ws.context.ts              # AsyncLocalStorage wrapper
├── gateway/
│   └── ws.gateway.ts              # Connection + event entrypoint
├── interceptors/
│   └── ws.interceptor.ts          # Logs --> / <--
├── decorators/
│   └── ws-event-id.decorator.ts   # Extract eventId from payload
└── utils/
    └── ws-id.generator.ts         # conn_* / evt_* generators
```

## Connection Context (IMPORTANT)

We store per-connection context using AsyncLocalStorage:

* `connectionId`
* `userId`
* optional `currentGameId`

This avoids passing IDs through function parameters.

## Strict Rules

### ❌ Never pass connectionId manually

Services must NOT receive:

```ts
processMove(connectionId, data) ❌
```

Instead:

```ts
processMove(data) ✔
```

and retrieve context internally.

### ❌ Do not log inside business logic

Only log in:

* Gateway (entry/exit)
* Interceptor layer

Services only log **important state transitions**, not transport info.

### ❌ No raw socket usage in services

Services must remain transport-agnostic.

## Recommended Event Naming

Use domain-based naming:

```text
game.move.play
game.move.validate
game.state.sync
friend.request.send
friend.request.accept
chat.message.send
```

## Debugging Strategy

To debug a full WebSocket flow:

1. Take `connectionId`
2. Search logs:

   ```text
   conn_a1b2c3d4
   ```
3. Follow chronological chain:

```text
CONNECT
  --> event
  service processing
  <-- response
DISCONNECT
```

## Difference with HTTP tracing

| HTTP                       | WebSocket                  |
| -------------------------- | -------------------------- |
| requestId                  | connectionId + eventId     |
| stateless                  | persistent                 |
| one request = one response | many events per connection |
| easy tracing               | requires strict discipline |

## Golden Rule

> If an event cannot be traced using `connectionId`, the system is considered broken.
