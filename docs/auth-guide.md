# Implementation guide — Authentication

**Stack:** NestJS 11 · Prisma 7 · PostgreSQL · @nestjs/jwt · passport-jwt · bcrypt

---

## Overview

```
POST /auth/register   →  hash password  →  create User  →  return { accessToken, refreshToken }
POST /auth/login      →  verify hash    →  return { accessToken, refreshToken }
POST /auth/refresh    →  validate RT    →  rotate       →  return { accessToken, refreshToken }
GET  /auth/me         →  JWT guard      →  return profile
```

- **Access token**: signed JWT, 15min lifetime, carried in `Authorization: Bearer <token>`
- **Refresh token**: opaque random string (48 bytes hex), 7d lifetime, stored hashed in the DB, rotated on every use

---

## Sequencing (who does what first)

```
oelleaum (DB / Prisma)                  teammate (NestJS)
────────────────────────────────────────────────────────────
[A] edit schema.prisma                  [1] install the npm packages
[B] create PrismaModule + PrismaService [2] add the env vars
[C] npx prisma migrate dev              [3] scaffold the auth/ files
[D] npx prisma generate                 [4] code AuthService / AuthController
[E] push the branch                     ← WAITS for [E] for integration tests
```

The teammate can compile as soon as [D] is done. Real DB tests require [E].

---

## oelleaum part — DB / Prisma

### 1. Edit `backend/prisma/schema.prisma`

Add `expiresAt` and `createdAt` to the `RefreshToken` model:

```prisma
model RefreshToken {
  id        Int      @id @default(autoincrement())
  tokenHash String   @unique
  userId    Int
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  expiresAt DateTime
  createdAt DateTime @default(now())
}
```

`User` and `Game` stay unchanged.

### 2. Create `backend/src/prisma/prisma.service.ts`

```typescript
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '../../generated/prisma/client.js';

@Injectable()
export class PrismaService extends PrismaClient
  implements OnModuleInit, OnModuleDestroy {

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
```

### 3. Create `backend/src/prisma/prisma.module.ts`

```typescript
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
```

`@Global()`: PrismaService will be injectable everywhere without importing PrismaModule in every module.

### 4. Register PrismaModule in `backend/src/app.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],   // AuthModule will be added by the teammate
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
```

### 5. Add the env vars in `.env` and `.env.example`

```bash
# .env (gitignored)
JWT_SECRET=replace_with_a_random_string_of_at_least_32_chars
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
```

```bash
# .env.example (committed)
JWT_SECRET=XXXXXX
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
```

### 6. Migrate and regenerate the client

```bash
# With the db container running (make dev):
docker exec -it backend-dev npx prisma migrate dev --name add_refresh_token_expiry

# Or from backend/ if NestJS runs outside Docker:
npx prisma migrate dev --name add_refresh_token_expiry

# Then regenerate the client (the expiresAt types appear in generated/prisma/):
npx prisma generate
```

> If the migration fails on `expiresAt NOT NULL`: the table has existing rows.
> Dev fix: `docker exec -it postgres-dev psql -U user -d transcendence -c 'TRUNCATE "RefreshToken";'`

---

## teammate part — NestJS Backend

### 1. Install the packages

```bash
cd backend
npm install @nestjs/jwt @nestjs/passport passport passport-jwt bcrypt
npm install -D @types/passport-jwt @types/bcrypt
```

Also check that `class-validator` and `class-transformer` are present (required for the DTOs):

```bash
ls node_modules/class-validator 2>/dev/null || npm install class-validator class-transformer
```

### 2. Directory tree to create under `backend/src/`

```
backend/src/
├── app.module.ts          ← add AuthModule here when ready
├── main.ts                ← add ValidationPipe + JWT_SECRET guard
├── prisma/
│   ├── prisma.module.ts   (delivered by oelleaum)
│   └── prisma.service.ts  (delivered by oelleaum)
└── auth/
    ├── auth.module.ts
    ├── auth.controller.ts
    ├── auth.service.ts
    ├── dto/
    │   ├── register.dto.ts
    │   └── login.dto.ts
    ├── strategies/
    │   └── jwt.strategy.ts
    └── guards/
        └── jwt-auth.guard.ts
```

### 3. `backend/src/main.ts`

```typescript
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module.js';

async function bootstrap() {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is required');
  }
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
```

### 4. `backend/src/auth/dto/register.dto.ts`

```typescript
import { IsString, IsEmail, MinLength, IsOptional } from 'class-validator';

export class RegisterDto {
  @IsString()
  @MinLength(3)
  username: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @MinLength(8)
  password: string;
}
```

### 5. `backend/src/auth/dto/login.dto.ts`

```typescript
import { IsString, MinLength } from 'class-validator';

export class LoginDto {
  @IsString()
  username: string;

  @IsString()
  @MinLength(8)
  password: string;
}
```

### 6. `backend/src/auth/strategies/jwt.strategy.ts`

```typescript
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service.js';

interface JwtPayload {
  sub: number;
  username: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET!,
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, username: true, email: true },
    });
    if (!user) throw new UnauthorizedException();
    return user; // becomes req.user in the controllers
  }
}
```

### 7. `backend/src/auth/guards/jwt-auth.guard.ts`

```typescript
import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
```

### 8. `backend/src/auth/auth.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';

@Module({
  imports: [
    PassportModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m' },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  // No need to import PrismaModule: it is @Global()
})
export class AuthModule {}
```

### 9. `backend/src/auth/auth.service.ts`

```typescript
import {
  Injectable,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import * as bcrypt from 'bcrypt';
import * as crypto from 'node:crypto';

const BCRYPT_ROUNDS = 12;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    try {
      const user = await this.prisma.user.create({
        data: { username: dto.username, email: dto.email, passwordHash },
        select: { id: true, username: true, email: true, createdAt: true },
      });
      return this.issueTokenPair(user.id, user.username);
    } catch (e: any) {
      if (e?.code === 'P2002') {
        throw new ConflictException('Username or email already taken');
      }
      throw e;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { username: dto.username },
    });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');
    return this.issueTokenPair(user.id, user.username);
  }

  async refresh(incomingToken: string) {
    const tokenHash = this.hashToken(incomingToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!stored || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
    await this.prisma.refreshToken.delete({ where: { id: stored.id } });
    return this.issueTokenPair(stored.user.id, stored.user.username);
  }

  async me(userId: number) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, username: true, email: true, createdAt: true },
    });
  }

  private async issueTokenPair(userId: number, username: string) {
    const payload = { sub: userId, username };
    const accessToken = this.jwt.sign(payload);
    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const tokenHash = this.hashToken(rawRefreshToken);
    await this.prisma.refreshToken.create({
      data: {
        tokenHash,
        userId,
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });
    return { accessToken, refreshToken: rawRefreshToken };
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
```

### 10. `backend/src/auth/auth.controller.ts`

```typescript
import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { Request } from 'express';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body('refreshToken') token: string) {
    return this.authService.refresh(token);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: Request & { user: { id: number } }) {
    return this.authService.me(req.user.id);
  }
}
```

### 11. Wire AuthModule into `app.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
```

---

## Interaction contract

### What oelleaum delivers

| Artifact | Path | Usage |
|---|---|---|
| `PrismaService` | `src/prisma/prisma.service.ts` | Injectable in AuthService |
| `PrismaModule` | `src/prisma/prisma.module.ts` | `@Global()`, imported once in AppModule |
| Generated types | `generated/prisma/index.js` | `User`, `RefreshToken` with `expiresAt` |
| Migration | `prisma/migrations/…_add_refresh_token_expiry/` | Adds the `expiresAt` column in the DB |

### What the teammate imports

```typescript
// In auth.service.ts — direct injection, no need to import PrismaModule
import { PrismaService } from '../prisma/prisma.service.js';
```

### Shared env vars

| Variable | Owner | Example value |
|---|---|---|
| `DATABASE_URL` | oelleaum (already in place) | `postgresql://user:password@db:5432/transcendence` |
| `JWT_SECRET` | both agree on it | (min 32 chars, random) |
| `JWT_ACCESS_EXPIRES_IN` | both | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | both | `7d` |

---

## Endpoint reference

| Method | Path | Guard | Body | Response |
|---|---|---|---|---|
| POST | `/auth/register` | none | `{ username, email?, password }` | `{ accessToken, refreshToken }` |
| POST | `/auth/login` | none | `{ username, password }` | `{ accessToken, refreshToken }` |
| POST | `/auth/refresh` | none | `{ refreshToken }` | `{ accessToken, refreshToken }` |
| GET | `/auth/me` | JwtAuthGuard | — | `{ id, username, email, createdAt }` |

---

## curl tests

```bash
BASE=http://localhost:3000

# 1. Register
curl -s -X POST $BASE/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"alice","email":"alice@example.com","password":"secret123"}' | jq .

# 2. Login (capture the tokens)
TOKENS=$(curl -s -X POST $BASE/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"alice","password":"secret123"}')
ACCESS=$(echo $TOKENS | jq -r .accessToken)
REFRESH=$(echo $TOKENS | jq -r .refreshToken)

# 3. Profile (protected)
curl -s $BASE/auth/me -H "Authorization: Bearer $ACCESS" | jq .

# 4. Refresh (rotation)
NEW=$(curl -s -X POST $BASE/auth/refresh \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$REFRESH\"}")
echo $NEW | jq .

# The old refresh token must fail with 401:
curl -s -X POST $BASE/auth/refresh \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$REFRESH\"}" | jq .

# 5. Expected errors
# Username already taken → 409
curl -s -X POST $BASE/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"alice","password":"secret123"}' | jq .

# Wrong password → 401
curl -s -X POST $BASE/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"alice","password":"wrong"}' | jq .

# No token → 401
curl -s $BASE/auth/me | jq .
```

---

## Gotchas

**1. `.js` extensions are mandatory**
The `tsconfig.json` uses `"moduleResolution": "nodenext"`. All local imports must end in `.js` (even if the source file is `.ts`). Without this: `ERR_MODULE_NOT_FOUND` at runtime.

**2. `class-validator` not bundled**
NestJS 11 does not include it. Check with `ls node_modules/class-validator` and install if absent.

**3. `JWT_SECRET` not defined**
The guard in `main.ts` throws an error at startup if the var is missing. Without this guard, NestJS would start with `undefined` as the secret — tokens would be accepted or rejected unpredictably.

**4. `expiresAt NOT NULL` with no default value**
If rows exist in `RefreshToken` before the migration, PostgreSQL will refuse it. In dev: truncate the table or start from an empty volume (`make dev-re`).

**5. Reuse for the WebSockets (jmagand)**
On the WS connection, inject `JwtService` into the gateway and call `jwtService.verify(token, { secret: process.env.JWT_SECRET })` to validate the token passed as a query param or header. The token is validated only once at connection time, not on every message.
