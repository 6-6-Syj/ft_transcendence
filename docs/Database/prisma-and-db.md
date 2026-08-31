# Database & Prisma — team reference

Everything you need to work with the database on the back end: what Prisma is, how
the schema maps to the real tables, how to query it from a Nest service, the
migration workflow, and how to set it up from scratch. Written for someone who's
never touched the DB on this project.

> ⚠️ The authoritative schema is always `backend/prisma/schema.prisma`. This note
> explains the *concepts* and the *patterns*; the code blocks below are trimmed for
> teaching and may lag a field or two behind the file. The models present today are:
> **User, RefreshToken, VerificationToken, Game, Friendship, Message, Block**, plus
> the enums **Status, Activity, TokenType, GameResult, Color, GameStatus**. Older
> "planned" models (`EloHistory`, `Achievement`, …) were dropped, not implemented.

---

## 1. The big picture (start here if DBs are new to you)

A **relational database** is a set of tables. A table is a spreadsheet: rows are
records, columns are fields, and tables reference each other by id (a *foreign
key* — FK).

An **ORM** (Object-Relational Mapper) lets you write TypeScript instead of raw
SQL. You describe your tables once in a schema file, and the ORM gives you a typed
client that writes the SQL for you.

**Prisma** is our ORM. It has two jobs:

- `prisma migrate` — reads `schema.prisma`, generates a SQL migration, applies it
  to PostgreSQL.
- `prisma generate` — generates a fully typed TypeScript client (`PrismaClient`)
  from the schema.

What this means for you day to day: you never write `SELECT * FROM "User" WHERE …`.
You write `prisma.user.findUnique({ where: { id } })` and TypeScript catches your
typos before the code even runs.

---

## 1bis. Why Postgres + Prisma (the technical choice — to defend in eval)

### Why PostgreSQL

- **Relational fit** — our data is heavily linked (a User has Games, RefreshTokens,
  Friendships, Messages…). Foreign keys and `@unique` constraints express that
  naturally and enforce integrity **in the database**, not just in code (a duplicate
  email is rejected by Postgres → error **P2002**).
- **ACID transactions & constraints** — the mandatory *simultaneous multi-user*
  requirement means state must not corrupt under concurrent actions. Postgres gives
  us atomic transactions (`$transaction`) and uniqueness constraints that hold even
  under a race.
- **Rich types** — we lean on native **`enum`s** (GameResult, GameStatus, Status,
  Activity, TokenType…) and **arrays** (`String[]` for `Game.fen` / `Game.moves`) —
  two Postgres features that let us avoid extra join tables.
- **Why not NoSQL (Mongo…)?** Our access patterns are joins and integrity
  constraints, not semi-structured documents — the relational model fits the domain.

### Why Prisma (the ORM — *minor module claimed*)

- **End-to-end type-safety** — the schema generates a typed TS client; field/type
  mistakes are caught at compile time, and we never hand-write SQL exposed to typos
  or injection.
- **Versioned migrations** — `prisma migrate` writes ordered, committed SQL
  migrations, so every teammate gets the exact same schema by running the app, and
  prod applies them on container start (`migrate deploy`). No "works on my machine".
- **One source of truth** — `schema.prisma` drives both the DB structure **and** the
  TS types; change a field once → migration + types update together.
- **Postgres driver adapter** (`@prisma/adapter-pg`) — the connection string is
  passed in code from `DATABASE_URL` (see §5), not baked in the schema.

---

## 2. How everything connects

```
backend/prisma/schema.prisma          ← the single source of truth
        │
        ├── prisma migrate ──► PostgreSQL tables (where real data lives)
        │
        └── prisma generate ─► PrismaClient (TS types + query builder)
                                     │
                               PrismaService   (thin Nest wrapper, @Global)
                                     │
                      injected into any service via the constructor
                      (AuthService, UsersService, GameService, …)
```

Change the schema → run a migration → **both** the database and the TypeScript
types update. The schema drives everything.

---

## 3. The schema today, model by model

The real `schema.prisma`. Postgres via the **driver adapter** (`@prisma/adapter-pg`),
so the `datasource` block only declares the provider — the connection string is
passed in code (see §5), not in the schema.

```prisma
datasource db {
  provider = "postgresql"
}
generator client {
  provider = "prisma-client-js"
}
```

### `User` — the core identity (everyone touches this)

```prisma
model User {
  id           Int      @id @default(autoincrement())
  username     String   @unique
  email        String   @unique   // unique login identifier
  passwordHash String?            // bcrypt hash, never the raw password; nullable for Google (OAuth) accounts
  createdAt    DateTime @default(now())

  gamesAsWhite  Game[]         @relation("WhitePlayer")
  gamesAsBlack  Game[]         @relation("BlackPlayer")
  refreshTokens RefreshToken[]
}
```

- `@id @default(autoincrement())` — primary key, Postgres assigns it.
- `@unique` on `username`/`email` — the DB rejects a duplicate `INSERT`/`UPDATE`
  with error **P2002**, which we catch in services (see §6). It also creates an
  index, so `WHERE email = …` is fast.
- `passwordHash` is **nullable on purpose**: Google (OAuth) accounts have no
  password, so the column stays empty for them.
- The relation fields (`gamesAsWhite`, …) create **no column** — they're virtual,
  used by Prisma to power `include`/`select`.

### `RefreshToken` — owned by jmagand (auth)

```prisma
model RefreshToken {
  id        Int    @id @default(autoincrement())
  tokenHash String @unique   // store the HASH of the token, never the raw value
  userId    Int
  user      User   @relation(fields: [userId], references: [id], onDelete: Cascade)
}
```

- We only ever store the **hash** of a refresh token — a DB leak must not hand out
  usable sessions.
- `onDelete: Cascade` — if a User row is deleted, its tokens go with it. We also
  delete them explicitly on logout to cut active sessions.

### `Game` — owned by pibreiss (game logic) + mvachon (stats/3D)

```prisma
model Game {
  id        Int      @id @default(autoincrement())
  whiteId   Int
  white     User     @relation("WhitePlayer", fields: [whiteId], references: [id])
  blackId   Int
  black     User     @relation("BlackPlayer", fields: [blackId], references: [id])
  result    String            // "ongoing" | "white_win" | "black_win" | "draw" | "canceled"
  fen       String[]          // one FEN per half-move → full replay of the board
  moves     String[]          // one UCI string per move ("e2e4"), optional, for analysis
  createdAt DateTime @default(now())
}
```

- Two FKs point to `User`, so the relations **must be named** (`"WhitePlayer"` /
  `"BlackPlayer"`) — Postgres can't have two anonymous FKs to the same table.
- `fen` and `moves` are Postgres **arrays** (`String[]`): the game stores its whole
  history, so a game can be replayed or resumed from any point.
- `result` is a plain `String` for now — see §8, it's a candidate for a Prisma
  `enum`.

### `Friendship` — pre-wired for the social feature

```prisma
model Friendship {
  id          Int    @id @default(autoincrement())
  requesterId Int
  requester   User   @relation("Requester", fields: [requesterId], references: [id], onDelete: Cascade)
  receiverId  Int
  receiver    User   @relation("Receiver", fields: [receiverId], references: [id], onDelete: Cascade)
  status      String // "pending" | "accepted"
}
```

> ⚠️ **This model isn't wired correctly yet** — see §8. It's in the file as a
> placeholder for the friends feature, but the `User` side of the relation is
> currently broken, so don't rely on it until that's fixed.

---

## 4. Relations at a glance

```
User ───< RefreshToken          (1 user → many tokens)
User ───< Game (as white)
User ───< Game (as black)
User ──── Friendship  (planned: as requester / as receiver)
```

---

## 5. The glue — `PrismaService` in NestJS

Written once (oelleaum); everyone else just injects it. It extends `PrismaClient`,
opens the connection on startup and closes it on shutdown, and uses the Postgres
driver adapter to get its connection string from `DATABASE_URL`:

```ts
// backend/src/prisma/prisma.service.ts
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  }
  async onModuleInit()    { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}
```

```ts
// backend/src/prisma/prisma.module.ts
@Global()                         // makes PrismaService injectable everywhere…
@Module({
  providers: [PrismaService],
  exports:   [PrismaService],     // …as long as it's exported
})
export class PrismaModule {}
```

Because `PrismaModule` is `@Global`, you import it **once** in `AppModule` and then
inject `PrismaService` anywhere without re-importing. (For how modules/services
fit together, see [`../Back-end/nestjs_overview.md`](../Back-end/nestjs_overview.md).)

---

## 6. Using Prisma from your service

Declare it in the constructor and query. A tour of the patterns you'll actually
use, all against real models:

```ts
@Injectable()
export class SomeService {
  constructor(private readonly prisma: PrismaService) {}

  // findUnique — by a @unique field; returns the row or null
  findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  // select — a POSITIVE allow-list: a secret can never leak by accident
  exportUser(id: number) {
    return this.prisma.user.findUnique({
      where: { id },
      select: { username: true, email: true, createdAt: true }, // no passwordHash
    });
  }

  // create — insert a game
  startGame(whiteId: number, blackId: number) {
    return this.prisma.game.create({
      data: { whiteId, blackId, result: 'ongoing', fen: [], moves: [] },
    });
  }

  // update — append the latest move/FEN and set the result
  finishGame(id: number, fen: string[], moves: string[]) {
    return this.prisma.game.update({
      where: { id },
      data: { fen, moves, result: 'white_win' },
    });
  }

  // include — pull related rows (e.g. a game with both players' usernames)
  gameWithPlayers(id: number) {
    return this.prisma.game.findUnique({
      where: { id },
      include: {
        white: { select: { id: true, username: true } },
        black: { select: { id: true, username: true } },
      },
    });
  }

  // deleteMany — e.g. kill every session of a user on logout
  killSessions(userId: number) {
    return this.prisma.refreshToken.deleteMany({ where: { userId } });
  }

  // $transaction — all-or-nothing: both statements commit together, or neither does
  logoutEverywhere(id: number) {
    return this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { status: 'OFFLINE' } }),
      this.prisma.refreshToken.deleteMany({ where: { userId: id } }),
    ]);
  }
}
```

**Handling the unique-constraint error.** Writing a duplicate `username`/`email`
makes Prisma throw `P2002`. Catch exactly that and turn it into a clean HTTP error
instead of a 500:

```ts
try {
  return await this.prisma.user.update({ where: { id }, data: dto });
} catch (e) {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
    throw new ConflictException('username or email already in use'); // 409
  }
  throw e;
}
```

(This is exactly what `UsersService.updateProfile` does — see `backend/src/users/`.)

---

## 7. Setup & migrations

### The migration workflow (the one you'll use most)

Whenever you change `schema.prisma`:

```bash
make migrate-dev      # → prisma migrate dev : diffs the schema, writes a SQL
                      #   migration under backend/prisma/migrations/, applies it,
                      #   and regenerates the TS client
```

Then **commit the generated `prisma/migrations/` files** — they're the shared,
ordered history of the DB. A teammate just runs the app and the new migration
applies automatically. In prod/CI, migrations run non-interactively via
`prisma migrate deploy` (wrapped by `make migrate`, run on container start before
Nest boots).

### Makefile targets

| Command | What it does |
|---|---|
| `make migrate-dev` | create + apply a new migration from schema changes (asks for a name). |
| `make migrate` | apply pending migrations without prompting (`migrate deploy`) — prod/CI. |
| `make db-shell` | open a `psql` shell in the dev DB container to inspect tables. |
| `make db-reset` | wipe the dev DB and re-apply every migration. **Deletes all dev data.** |
| `make check-db` | launch **Prisma Studio** (visual DB browser) via the `tools` profile. |

### From-scratch setup (already done, here for reference)

- **Postgres** runs as the `db` service in `docker-compose.dev.yml`
  (`postgres:17-alpine`, port 5432, named volume `postgres_data` for persistence,
  a `pg_isready` healthcheck; `backend` waits on `db` being healthy).
- **`.env`** holds `DATABASE_URL`, `POSTGRES_USER`, `POSTGRES_PASSWORD`,
  `POSTGRES_DB` (template in `.env.example`). `DATABASE_URL` is what
  `PrismaService` feeds to the driver adapter.
- First time on a fresh DB: `make dev` (starts db + backend + frontend), wait for
  `db` healthy, then `make migrate-dev` (name it `init`), and commit the migration.
- Verify with `make check-db` (Prisma Studio) or `make db-shell` (`\dt` lists
  tables).

---

## 8. Decisions & things to defend in eval

The rough edges flagged in earlier versions of this note are **now resolved** —
kept here as a short changelog because they're exactly the kind of thing an
evaluator asks about.

> ✅ **`Friendship` is wired.** `User` has the four named back-relations
> (`friend1`/`friend2` + `requester`/`receiver`) and `Friendship` has
> `@@unique([friend1Id, friend2Id])` so a duplicate pair is rejected with **P2002**
> (catchable, no 500). `friend1Id/friend2Id` are stored as an ordered `(min, max)`
> pair so `A↔B` and `B↔A` collapse to one row.

> ✅ **`RefreshToken` has `createdAt` + `expiresAt`** and `@@index([userId])` — the
> token-expiry / session-cleanup logic works, and per-user lookup/deletion is
> indexed.

> ✅ **`result` is a real `enum GameResult`** (`ONGOING | WHITE_WIN | BLACK_WIN |
> DRAW`) — typos can't be inserted. `GameStatus`, `Color`, `Status`, `Activity`,
> `TokenType` are enums too. A **canceled** game is `deleteMany`-d, never stored,
> so there's no `CANCELED` value.

> ✅ **`VerificationToken`** backs email account-validation and password-reset
> (`type` enum), feeding the mail flow (see the mail service).

> 🟠 **`Game.blackId` stays non-nullable — by decision.** Games **vs the AI are not
> persisted** (no human black player). If a game-stats module is ever added and we
> want to store vs-bot games, `blackId` must become `Int?` (+ nullable `black`
> relation). Trade-off to state out loud, not a bug.

> 🟡 **`User.status` / `User.activity`** (ONLINE/OFFLINE, AVAILABLE/IN_QUEUE/IN_GAME)
> drive presence + matchmaking. Make sure they're actually reset on
> disconnect/logout so nobody is stuck `IN_GAME` — worth a manual check before rendu.
