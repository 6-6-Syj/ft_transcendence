# Authentication Architecture Overview

## 1. `@Public()` Decorator (`public.decorator.ts`)

**Role: The VIP Pass.**

* Marks a route as public.
* When the system sees this flag, it skips JWT authentication.
* Examples: `login`, `register`, and `refresh`.

---

## 2. Global JWT Guard (`jwt-auth.guard.ts`)

**Role: The Security Guard.**

* Checks every incoming request.
* Before allowing access, it verifies:

  * If the route is public → access is granted immediately.
  * Otherwise → a valid JWT is required.

---

## 3. JWT Strategy (`jwt.strategy.ts`)

**Role: The Identity Checker.**

* Extracts the JWT from the request.
* Verifies that the token is valid and authentic.
* If valid, checks the database to confirm the user still exists.
* Returns only the safe user information needed by the application.

---

## 4. Express Request Interface (`auth-request.interface.ts`)

**Role: The TypeScript Helper.**

* Passport automatically adds a `user` object to `req`.
* By default, TypeScript does not know what properties this object contains.
* We extend the Express types to define fields like `id`, `email`, etc.
* This allows us to safely use `req.user.id` without TypeScript errors.

---

## 5. Auth Controller (`auth.controller.ts`)

**Role: The Request Manager.**

* Uses `@Public()` on `register`, `login`, and `refresh` because users don't have an access token yet.
* Manages the Refresh Token cookie using `@Res({ passthrough: true })`.
* On logout, uses `req.user.id` to remove the user's refresh tokens from the database.

---

## 6. Auth Module (`auth.module.ts`)

**Role: The Configuration Hub.**

* Connects all authentication-related components together.
* Registers the `JwtStrategy` in the `providers` array.
* Without it, Passport cannot validate JWTs and throws an **"Unknown strategy"** error.

---

## Authentication Flow

1. A request arrives.
2. The **JWT Guard** checks whether the route is public.
3. If the route is protected, a JWT is required.
4. The **JWT Strategy** validates the token and the user.
5. User information is attached to `req.user`.
6. The **Controller** processes the request using that user data.
