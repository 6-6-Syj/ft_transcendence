# JWT Authentication Implementation Guide

This document breaks down the complete JWT (JSON Web Token) authentication flow implemented in this NestJS project. We cover everything from the libraries we use to the specific security choices like HttpOnly cookies and token rotation.

---

## Libs

*   **`@nestjs/jwt`**: The engine. It handles signing (creating) and verifying (checking) our JSON Web Tokens.
*   **`@nestjs/passport` & `passport-jwt`**: The strategy. While our code below focuses on the logic, these libs are the standard for protecting routes via Guards later on.
*   **`bcryptjs`**: The security guard. We never store passwords as plain text! `bcryptjs` hashes them irreversibly.
*   **`cookie-parser`**: The reader. It allows NestJS to read cookies sent by the browser.

---

## 1. `AuthModule`

In NestJS, we need to tell the `JwtModule` how to behave. We don't just import it; we **configure** it asynchronously.

```typescript
JwtModule.registerAsync({
  inject: [ConfigService],
  useFactory: async (configService: ConfigService) => ({
    secret: configService.get<string>('JWT_SECRET'),
    signOptions: { 
      expiresIn: configService.get('JWT_EXPIRATION'),
    },
  }),
}),
```

We use the `ConfigService` here. This means we don't hardcode secrets (like `MY_SECRET_KEY`) in the code. Instead, we read them from `.env` files. This is crucial for security (so you don't accidentally commit your password to GitHub).

---

## 2. `AuthService`

The service handles four main jobs: **Register**, **Login**, **Refresh**, and **Logout**.

### A. Registration

**Hashing**: We use `bcrypt` with a "salt" of 12 rounds.
    *   *Concept*: A salt adds random data to the password before hashing it. This ensures that even if two users have the password "password123", their hashes in the database will look completely different.
```typescript
const saltRounds = 12; 
const hashedPassword = await bcrypt.hash(dto.password, saltRounds);
```

We store the **hash**, not the password.

### B. Login (The Double Token Strategy)

When a user logs in, we don't just give them one key. We give them **two**:

```typescript
const tokens = await this.generateTokens(user.id, user.email || '');
```

**Generate Tokens**:

1. **Access Token**: Short-lived (e.g., 15 mins). Sent in every API request to prove identity.
2. **Refresh Token**: Long-lived (e.g., 7 days). Stored securely to get a new Access Token when the old one expires.
3.  **Save Refresh Token**:
    ```typescript
    const hashedToken = await bcrypt.hash(token, 12);
    await this.prisma.refreshToken.create({ ... })
    ```
*Security*: We hash the refresh token before saving it to the DB. If the database is stolen, the attacker can't use these tokens to log in.

### C. Refreshing Tokens (The Rotation Game)

This is the most sophisticated part. When the Access Token expires, the client sends the Refresh Token to get a new pair.

```typescript
/* Check if one token in base correspond to send token */
for (const rt of user.refreshTokens) {
  const isMatch = await bcrypt.compare(refreshToken, rt.tokenHash);
  // ...
}

/* If a token is found, we delete it to prevent reuse attacks */
if (matchedTokenId) {
  await this.prisma.refreshToken.delete({ where: { id: matchedTokenId } });
}
```

**Why delete the old one immediately? (Token Rotation)**
Imagine a hacker steals a Refresh Token. If you use it, you get a new one. If the victim uses the *old* stolen token 1 second later, we realize it was already used ("matchedTokenId" was deleted). We reject the request. This stops replay attacks.

### D. Logout

```typescript
await this.prisma.refreshToken.deleteMany({ where: { userId: userId } });
```
Simple and effective: we remove all refresh tokens for this user from the database. The cookie is cleared on the client side (see Controller).

---

## 3. `AuthController`

The controller bridges the HTTP requests and our service logic. It handles a crucial security feature: **HttpOnly Cookies**.

### The Login Flow

```typescript
res.cookie('refreshToken', result.refreshToken, {
  httpOnly: true,
  sameSite: 'strict',
  maxAge: 7 * 24 * 60 * 60 * 1000, 
});
```

*   **`httpOnly: true`**: It tells the browser: *"This cookie is for HTTP transmission only. JavaScript (XSS attacks) cannot read it."*
*   **`sameSite: 'strict'`**: Prevents CSRF (Cross-Site Request Forgery). The cookie is only sent for requests originating from *your* site.
*   **Removing it from the JSON response**:
    ```typescript
    const { refreshToken, ...publicData } = result;
    return publicData;
    ```
    The client receives the Access Token (to store in memory/localStorage) but the Refresh Token is hidden in the cookie.

### The Refresh Flow

```typescript
const refreshToken = req.cookies['refreshToken'];
```
We don't look for the token in the JSON body (`@Body()`); we look for it in the cookies (`req.cookies`). This keeps the token out of the URL and body, making it harder to leak.

---

## 4. Global Configuration (`main.ts`)

Two small but vital setups in the bootstrap file:

```typescript
app.use(cookieParser()); 
```
NestJS doesn't parse cookies by default. Without this middleware, `req.cookies` would be undefined.

```typescript
app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
```
This activates the validation rules defined in our DTOs (like `@IsEmail()`). It automatically strips out any data that isn't defined in the DTO, preventing "mass assignment" attacks.

---

## Summary of the Flow

1.  **User Registers** -> Password hashed -> User saved in DB.
2.  **User Logs in** -> Password checked -> **Access Token** (JSON) + **Refresh Token** (HttpOnly Cookie) generated.
3.  **User makes API calls** -> Sends **Access Token** in Headers (`Authorization: Bearer ...`).
4.  **Access Token expires** -> Frontend calls `/auth/refresh` -> Backend checks **Cookie** -> Generates new pair -> Rotates the Refresh Token in DB.
5.  **User Logs out** -> Cookie cleared -> DB tokens deleted.