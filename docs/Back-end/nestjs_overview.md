# NestJS building blocks — module, controller, service

If you're joining the backend and need to add a feature (a new resource, an
endpoint, some logic), this is the note for you. It explains the three pieces
every Nest feature is made of — **module, controller, service** — and how they fit
together, using the **Users module** (`backend/src/users/`) as a real, working
example you can open side by side.

By the end you should be able to scaffold and wire your own feature the same way.

---

## 1. The mental model

Nest splits each feature into three responsibilities:

```
        HTTP request
             │
             ▼
   ┌──────────────────┐   "what URL, what verb, what params"
   │    Controller    │   — thin: parse the request, call the service, return
   └────────┬─────────┘
            │ calls
            ▼
   ┌──────────────────┐   "the actual logic"
   │     Service      │   — business rules, talks to the DB (Prisma)
   └──────────────────┘
            ▲
            │ both registered by
   ┌──────────────────┐   "the box that groups them"
   │      Module      │   — declares which controllers + services belong together
   └──────────────────┘
```

The rule of thumb: **controllers stay dumb, services hold the logic, modules just
wire things up.** A controller method should read like "take this input, hand it
to the service, return what comes back". If you're writing `if`s and DB queries in
a controller, it belongs in the service.

---

## 2. Scaffold it (don't hand-write the boilerplate)

The Nest CLI generates all of it for you:

```bash
nest g resource users    # module + controller + service + dto + spec files
# or one piece at a time:
nest g module users
nest g controller users
nest g service users
```

Then you fill in the logic. The recommended order to build a feature:

```
DTO → Service → Controller → Module → import into AppModule
```

i.e. define the shape of your input, write the logic, expose it over HTTP, group
it, then plug the group into the app.

> ⚠️ **This project is ESM.** Every relative import ends in **`.js`** (yes, even
> for `.ts` files — that's how Node resolves ESM). Look at the existing imports:
> `import { UsersService } from './users.service.js';`. Forget the `.js` and it
> won't resolve at runtime.

---

## 3. The service — where the logic lives

`users.service.ts`:

```ts
@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async getMyProfile(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, username: true, avatarUrl: true, status: true, createdAt: true },
    });
    if (!user) throw new NotFoundException(`User ${userId} not found`);
    return user;
  }

  async updateProfile(userId: number, dto: UpdateUserDto) { /* ...Prisma update... */ }
}
```

Two things to understand here:

- **`@Injectable()`** marks the class as something Nest can create and hand to
  others. That's the heart of Nest's *dependency injection*: you never write
  `new UsersService()` — Nest builds it and injects it where it's needed.
- **`constructor(private prisma: PrismaService)`** is doing two jobs at
  once. The `private` shorthand declares *and* assigns `this.prisma` in
  one line (a TypeScript "parameter property"). And Nest reads the parameter's
  **type** (`PrismaService`) to know what to inject. That type-based injection
  only works because `emitDecoratorMetadata` is on in `tsconfig.json` (it is, by
  Nest's default).

Where does `PrismaService` come from? `PrismaModule` is `@Global`, so importing it
**once** in `AppModule` makes `PrismaService` injectable everywhere — including
here — without re-importing it in every module.

**Throwing for errors.** Notice `throw new NotFoundException(...)`. You don't build
error responses by hand; you throw a Nest HTTP exception and it becomes the right
status code + JSON automatically (`NotFoundException` → 404,
`ConflictException` → 409, `UnauthorizedException` → 401…).

---

## 4. The controller — mapping URLs to the service

`users.controller.ts`:

```ts
@Controller('users')                       // route PREFIX, not the full path
export class UsersController {
  constructor(private usersService: UsersService) {}   // same DI as the service

  @Get('me')                               // final route: GET /users/me
  getMyProfile(@Req() req: any) {
    return this.usersService.getMyProfile(req.user.id);
  }

  @Patch('me')
  updateMyProfile(@Req() req: any, @Body() dto: UpdateUserDto) {
    return this.usersService.updateProfile(req.user.id, dto);
  }
}
```

The pieces:

- **`@Controller('users')`** sets a route *prefix*. Combined with `@Get('me')`
  the full route is `GET /users/me`. The class-level decorator + the
  method-level decorator concatenate.
- **`@Get` / `@Patch` / `@Delete`** map HTTP verbs to methods. One controller
  usually has several routes, each doing a different action.
- **Parameter decorators** pull pieces out of the request:
  - `@Req() req` — the raw request. Here we read `req.user.id`, which the auth
    guard put there from the JWT (see §6).
  - `@Body() dto: UpdateUserDto` — the JSON body, typed and validated (see §5).
  - `@Param('username') username: string` — a URL param (as in the real
    `@Get(':username')` lookup route). For numeric params, add `ParseIntPipe`:
    `@Param('id', ParseIntPipe) id: number` converts the string to a number **and**
    auto-400s if it isn't a valid integer (`/users/abc` → 400, not a crash).
- **Just `return` the value.** Return a plain object or a Promise and Nest
  serialises it to JSON for you. No `res.json()`, no manual status code for the
  happy path.

> 🔒 **Security pattern worth copying:** notice we take the user id from
> `req.user.id` (the JWT), **never** from the URL. Your own private profile lives
> at `GET /users/me` — an endpoint like `GET /users/:id` that returned private
> fields would let anyone read anyone's data by guessing an id.
> "Identity comes from the token, not the URL" is the rule for anything
> user-scoped.

---

## 5. The DTO — validating input

A DTO ("Data Transfer Object") is a class describing the shape of an incoming
body, with validation rules as decorators. `dto/update-user.dto.ts`:

```ts
export class UpdateUserDto {
  @IsOptional() @IsString() @Length(3, 20)
  @Matches(/^[a-zA-Z0-9_-]+$/, { message: 'username: alphanum, _ and - only' })
  username?: string;

  @IsOptional() @IsEmail()
  email?: string;
}
```

These `class-validator` decorators do nothing on their own — they're enforced by
the **global `ValidationPipe`** turned on in `main.ts`:

```ts
app.useGlobalPipes(new ValidationPipe({
  whitelist: true,            // strip fields not declared in the DTO
  forbidNonWhitelisted: true, // 400 if the body has an unknown field
}));
```

So by the time a `@Body() dto: UpdateUserDto` reaches your controller, it's
already been validated and cleaned. A malformed email never reaches your logic —
it's a 400 before that. **Always type your body as a DTO**; never read raw
`req.body`.

---

## 6. The module — wiring, and plugging into the app

`users.module.ts` groups the pieces:

```ts
@Module({
  imports: [PrismaModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],   // so other modules can inject UsersService
})
export class UsersModule {}
```

It just says "these controllers and these providers (services) belong together".
But a module does nothing until it's **imported into `AppModule`**:

```ts
// app.module.ts
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), PrismaModule, AuthModule, UsersModule, MailModule],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },  // ← global auth guard
  ],
})
export class AppModule {}
```

> 🐛 **The classic first bug:** you write a perfect controller, hit the route, and
> get a **404 with no error anywhere**. Cause: you forgot to add your module to
> `AppModule`'s `imports`. Nest never registered the routes. This *will* happen to
> you once — now you'll recognise it.

**The global guard.** `{ provide: APP_GUARD, useClass: JwtAuthGuard }` registers
`JwtAuthGuard` for **every** route in the app. That's why the users controller can
trust `req.user` exists without importing or applying a guard itself — the global
guard ran first, validated the JWT, and attached the user. Routes that should be
public (login, register) opt out with a `@Public()` decorator. So:

- **Default = protected.** New routes you add are guarded automatically.
- If a route 401s when it shouldn't, it's probably meant to be `@Public()`.

---

## 7. Recap — adding your own feature

1. `nest g resource myfeature` (or module/controller/service individually).
2. Write the **DTO(s)** for any request body, with `class-validator` decorators.
3. Put the **logic in the service** — inject `PrismaService`, throw Nest
   exceptions for errors.
4. Keep the **controller thin** — map verbs/routes, pull input with parameter
   decorators, take user identity from `req.user` (never the URL), `return` the
   service result.
5. Declare both in your **module**, then **import the module into `AppModule`**.
6. Remember: ESM `.js` imports, and your routes are guarded by default.

For a fully worked feature built exactly like this, read the real files in
[`backend/src/users/`](../../backend/src/users/).
