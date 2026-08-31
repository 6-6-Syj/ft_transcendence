# HTTP Logging & Request Tracing

This document outlines the architecture used for tracing HTTP requests across the application without polluting business logic.

## Purpose
To assign a unique `requestId` to every incoming HTTP request, allowing us to track its exact path through Interceptors, Controllers, and Services using a simple `Ctrl+F`.

## Request Lifecycle
1. **Middleware** generates a short unique ID (`req_xxxxxxxx`).
2. **AsyncLocalStorage** stores the ID in a global context (the "magic backpack").
3. **Interceptor** logs the incoming request (`-->`).
4. **Service** retrieves the ID from context to log business logic operations.
5. **Interceptor** logs the outgoing response with status code and duration (`<--`).

## File Structure
```text
src/common/
├── context/
│   └── request.context.ts     # AsyncLocalStorage wrapper & getRequestId() helper
├── middleware/
│   └── request-id.middleware.ts # Generates ID, sets x-request-id header
└── interceptors/
    └── http-logging.interceptor.ts # Logs --> and <-- with duration/status
```
*(Activated globally in `main.ts`)*

## Log Format
We use arrow prefixes to easily identify the request phase, even if logs interleave due to Node.js async nature.

```text
[HTTP]         --> [req_a1b2c3d4] PATCH /users/me
[UsersService]     [req_a1b2c3d4] Update profile userId=1
[HTTP]         <-- [req_a1b2c3d4] PATCH /users/me 200 +4ms
```

## Strict Rules
* **Never pass `requestId` as a parameter.** Controllers must remain clean. Always use `getRequestId()` directly inside Services.
* **Don't log GET requests in Services.** The HTTP Interceptor already logs the route and timing. Only log mutations (POST, PATCH, DELETE) in the Service layer.
* **Rely on the ID, not the timestamp.** When debugging, search for the `req_` ID, not the time, to see the full synchronous chain of a specific user action.