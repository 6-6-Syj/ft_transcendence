# The Chess Bot — Algorithm, Rust & WASM

This is the one note to read if you want to understand how the AI opponent works,
end to end: the search algorithm that picks a move, how the Rust engine is built,
and how that engine ends up running inside the browser through WebAssembly and a
Web Worker.

Measuring and optimising the engine (tests, benchmarks, flamegraphs, optimisation
log) is covered in **§6 “Tests, Benchmarks & Profiling”** at the bottom of this note.

---

## 1. The big picture

The bot is a **Rust chess engine** compiled to **WebAssembly**. It lives in
`chess-engine/` and exposes a tiny API through `#[wasm_bindgen]`. The frontend calls
it like a normal JS module, but the heavy thinking happens in compiled Rust
running off the main thread.

```
You click a piece (Babylon 3D scene)
  └─ React sends the move to the server for validation (ALWAYS, even vs the bot)
       └─ server replies with the new FEN
            └─ React posts that FEN to a Web Worker
                 └─ worker calls ChessEngine.find_best_move(fen)   ← WASM / Rust
                      └─ Rust searches the game tree, returns a UCI move ("d7d5")
                 └─ worker posts the move back
            └─ React applies it, Babylon animates it
```

Two things to keep in mind from the start:

- **The boundary between JS and Rust only ever carries strings.** A FEN string
  goes in, a UCI move string comes out. No structs cross over.
- **The bot is 100% client-side.** It is never trusted to write a result — the
  server is authoritative for PvP. The bot is just a move generator the client
  consults.

> **FEN** (Forsyth–Edwards Notation) encodes a whole position in one string.
> **UCI** move notation encodes a single move as `<from><to>` (+ promotion
> piece), e.g. `e2e4`, `e7e8q`.

### Why Rust + WASM (the technical choice — to defend in eval)

- **Performance** : a chess engine explores millions of nodes per move (minimax +
  alpha-beta). Rust compiles to fast native code with **no garbage collector** —
  essential to search deep (depth ~12) within a few-seconds budget.
- **WASM to run in the browser** : the bot is **100% client-side**. Rust compiled to
  WebAssembly runs at near-native speed inside the tab, with no dedicated compute
  server. The JS↔Rust boundary is deliberately minimal — **a FEN goes in, a UCI move
  comes out** (only strings cross).
- **Web Worker** : the search runs on a separate thread so it never freezes the UI
  (React + the Babylon 3D scene) while the bot is thinking.
- **Security / trust** : even against the bot, the **server stays authoritative** on
  move legality. The bot is only a move *generator* the client consults — it can't
  write a game result.

### Architecture decisions related to the game (settled)

| Question | Decision |
|---|---|
| Move validation | **Always server-side** (in-house TS validator, `backend/src/validation-moove/`), including vs the bot. The server is authoritative; the client only renders. |
| Bot move | The client computes the move via the WASM engine, then **sends it to the server for validation**, exactly like a human move. |
| Timer | **Server is the source of truth** (times stored on `Game`: `turnStartedAt` + `whiteTimeMs`/`blackTimeMs`), tick broadcast over WebSocket. |
| Auth | HTTP JWT (access + refresh, refresh hashed in DB), token passed to the WebSocket on connect. |
| Persisting vs-bot games | **Not persisted** (no human black player → `Game.blackId` is non-nullable). |

---

## 2. How the bot thinks — the algorithm

### Minimax — the core idea

Everything the engine does is in service of one simple algorithm. Start with the
intuition, then the mechanics.

**The intuition.** To choose a move, you imagine playing it, then imagine your
opponent replying with *their* best move, then your best reply to that, and so
on. You assume the opponent always plays the move that's worst for you. The value
of a move is "how good the position is once both sides have played optimally for a
few moves". You pick the move with the best such value. That's minimax: **you
maximise, the opponent minimises, alternating at each level.**

**The mechanics.** The engine builds a **game tree**. The current position is the
root, every legal move is a branch, and we keep branching until we hit a depth
limit. The positions at the bottom (leaves) get a number from the *static
evaluation* (next section). Then those numbers "bubble up": at a level where
*you* move, each node takes the **max** of its children; at a level where the
*opponent* moves, each node takes the **min**. "Depth 6" = look 6 half-moves
(plies) ahead.

A worked 2-ply example — White to move at the root, so White MAXimises and Black
MINimises one level down. Leaf scores are from White's point of view (higher =
better for White):

```
                 root  (White to move → MAX)         → picks B (value 1)
               /                       \
          move A                       move B
        (Black → MIN = -3)          (Black → MIN = +1)
        /        \                  /        \
      -3         +2               +5         +1        ← leaves (static eval)
```

Black, minimising, would answer move A with the −3 line and move B with the +1
line. So from White's side A is worth −3 and B is worth +1. White maximises and
plays **B**. Notice the final value came from assuming *best play by both sides* —
that's the whole point.

In code, the recursion walks the tree on a single `Board`: it **applies** a move,
recurses one level deeper, then **undoes** it before trying the next move — so
there's only ever one board in memory, mutated and restored, never copied per
node.

### Static evaluation — what we're maximising

When the search reaches a leaf, `evaluate(board)` returns a score in centipawns
(pawn = 100, positive = good for White). It combines:

| Component | What it measures |
|---|---|
| **Material** | Pawn 100, Knight 320, Bishop 330, Rook 500, Queen 900. Kept incrementally in `board.score` on every move. |
| **Piece-Square Tables (PST)** | A per-piece 8×8 bonus table — a knight in the centre is worth more than one on the rim. The king has two tables (shelter in the opening, activity in the endgame) blended by `game_phase`. |
| **King safety** | +10 per shielding pawn, −20 per adjacent enemy piece, weighted by phase. |
| **Endgame mop-up** | Once one side is down to a bare king, reward driving it into a corner, keeping kings close, and cutting its escape lines (rook on the same rank/file, bishop on the same diagonal). Speeds up converting won endgames. |

### Alpha-Beta — pruning the tree

Pure minimax visits every leaf, which is exponential in depth — far too slow.
**Alpha-Beta** gives the *exact same answer* while skipping branches that can't
matter. It carries two running bounds down the tree:

- `α` = the best score the **maximising** side is already guaranteed somewhere
  else.
- `β` = the best score the **minimising** side is already guaranteed somewhere
  else.

As soon as `α ≥ β` at a node, the rest of that node is irrelevant and we stop
exploring it — a *cutoff*.

Concretely: suppose White (maximising) has already found a move worth **50**
elsewhere, so `α = 50`. Now it's exploring a Black (minimising) node, and Black
finds a reply worth **40**. Black will obviously take *at least* something ≤ 40
here — but White already has 50 available elsewhere and would never enter this
node. So there's no point checking Black's other replies: **cutoff**, move on.

Because Alpha-Beta only prunes once it has *something to compare against*, its
whole effectiveness depends on **finding good moves first**. Try the best move
early and α/β tighten fast, pruning most of the tree. Try moves in a bad order and
you prune almost nothing. That's why move ordering (below) is where most of the
engine's real strength lives.

### Move ordering — why the engine is fast

Alpha-Beta is only as good as its move ordering. The engine tries moves in this
priority:

| Priority | Source | Idea |
|---|---|---|
| 1 | **TT move** | The best move found last time we saw this position (most reliable). |
| 2–3 | **Killer moves** | Quiet moves that caused a cutoff at this depth before — likely good again. |
| 4 | **Captures (MVV-LVA)** | Most-Valuable-Victim / Least-Valuable-Attacker: PxQ before QxP. |
| 5 | **History heuristic** | Quiet moves that historically caused cutoffs, scored by `depth²`. |

### Iterative deepening & time control

The engine doesn't jump straight to depth N. It searches depth 1, then 2, then
3… up to `max_depth`. Each pass fills the transposition table, which makes the
next pass order moves better and run faster despite the repeated work. It also
gives a natural time budget: the last *completed* pass always holds a valid best
move, even if the next one is aborted mid-flight.

**Aspiration windows** sharpen this: from depth 3 on, the search starts with a
narrow window around the previous score (`[prev−50, prev+50]`) and only widens it
if the real score falls outside.

### The optimisations actually in the codebase

All active in `engine/minimax.rs`:

- **Transposition Table (TT) + Zobrist hashing** — the same position can be
  reached by different move orders. We hash the board (XOR of per-piece-per-
  square random numbers, updated incrementally in O(1) per move) and cache the
  result, keyed by hash. Each entry carries a `flag` (Exact / LowerBound /
  UpperBound) that says how much to trust the cached score given Alpha-Beta.

  **TT sizing.** At depth 12 the engine explores ~5 M nodes per move. With
  `TT_SIZE = 1 << 22` (4 194 304 slots) the table rarely fills before the
  mid-game; with a smaller size it saturates in 2–3 moves and starts evicting
  useful entries. Each slot is 24 bytes, so 4 M slots = **96 MB** total
  allocation at startup. (Measuring the fill rate per move is tracked in
  the `find_best_move` console log: `tt=N/4194304 (X% Y/96MB)`.)

  **CompactMove.** The TT only needs three pieces of information from a move for
  ordering purposes: `from` square, `to` square, and promotion piece. Storing the
  full `Move` struct (which carries board-state snapshots like `prev_hash`,
  `prev_score`, castle rights…) wasted ~60 bytes per slot. The `best_move` field
  in `TtEntry` is now a `Option<NonZeroU16>` — a 15-bit encoding
  (`from[0..5] | to[6..11] | promo[12..14]`) that fits in 2 bytes with niche
  optimisation. Compared to the full `Move` approach this shrinks each entry
  from ~72 to 24 bytes, triples cache density, and measured −14 % nodes/ms at
  depth 12 on the start position.
- **Principal Variation Search (PVS)** — search the first (best-ordered) move
  with a full window, scout the rest with a null window, re-search only if a
  scout beats α. In a well-ordered list, re-searches are rare.
- **Null Move Pruning** — let the side to move "pass" and search shallower; if
  the position is still winning for them after a free move, prune. Disabled in
  check and in pawn-only endgames (zugzwang risk).
- **Late Move Reductions (LMR)** — search late, quiet moves shallower; re-search
  at full depth only if one surprises us. Skipped for captures, promotions,
  checks and killers.
- **Quiescence search** — at depth 0, don't trust the static score blindly: keep
  searching *captures only* until the position is quiet. Avoids the horizon
  effect (stopping mid-trade gives a lying score).
- **Check extensions** — a move that gives check searches +1 deeper, so we don't
  cut off in the middle of a forcing sequence.
- **Futility / delta pruning** — skip quiet moves (or losing captures in
  qsearch) that provably can't lift α even in the best case.
- **Draw detection** — return 0 on threefold repetition (`game_history`) and the
  50-move rule (`fifty_count`).

### The whole search at a glance

```
iterative_deepening (depth 1 → max, time-bounded)
  └── aspiration_search (narrow window around the previous score)
        └── find_best_move (root node)
              └── minimax (alpha-beta + PVS)
                    ├── TT lookup → early return on hit
                    ├── null move pruning
                    ├── move ordering (TT / killers / MVV-LVA / history)
                    ├── for each move:
                    │     ├── futility pruning (depth 1)
                    │     ├── LMR (reduced depth)
                    │     ├── check extension (+1)
                    │     └── recurse into minimax
                    └── quiescence search (depth 0 → captures only)
```

---

## 3. Reading the Rust (you don't need to *write* it)

The goal here is to be able to *read* the engine, not to learn Rust from scratch.
A few patterns cover most of the code.

### Enums that carry data

Rust enums aren't just labels — a variant can hold values. This is the spine of
the board model:

```rust
pub enum Cell {
    Occupied(Piece, Color),   // a square holds a piece AND a colour
    Free,                     // …or nothing
}
```

You read them with `match` (handle every case) or `if let` (one case):

```rust
match board[(row, col)] {
    Cell::Occupied(piece, color) => { /* have both */ }
    Cell::Free => { /* empty */ }
}

if let Cell::Occupied(Rook, color) = board[(r, c)] { /* only rooks */ }
```

`Option<T>` is the same idea, standing in for `null`: it's either `Some(value)`
or `None`. `Option<Move>` is everywhere in the engine ("the best move so far,
which might not exist yet").

### Structs and `impl`

Data lives in a `struct`; methods live in a separate `impl` block:

```rust
pub struct Board {
    pub grid: [[Cell; 8]; 8],
    pub score: i32,
    pub hash: u64,
    // ...
}

impl Cell {
    pub fn is_empty(&self) -> bool { matches!(self, Cell::Free) }
}
```

`&self` = read-only borrow of the instance, `&mut self` = it can mutate.

### Borrowing — the one thing to internalise

- `&Board` — read-only borrow.
- `&mut Board` — mutable borrow; **only one at a time**.
- no `&` — ownership moves (rare here).

That's why `minimax` takes `board: &mut Board`: it applies a move, recurses, then
**undoes** it on the same board rather than copying it.

### `#[derive(...)]` and conditional compilation

`#[derive(Copy, Clone, PartialEq, Debug)]` auto-generates trait impls. `Copy`
matters for `Move`: it's copied bitwise millions of times per second, with no
`.clone()` calls.

`#[cfg(...)]` picks code at compile time per target. The engine uses it to have
two versions of timing/RNG — one for `wasm32` (browser), one for native:

```rust
#[cfg(target_arch = "wasm32")]
fn now_ms() -> f64 { /* web_sys::performance().now() */ }

#[cfg(not(target_arch = "wasm32"))]
fn now_ms() -> f64 { /* std::time::SystemTime */ }
```

This split is exactly what lets us run the same engine in the browser **and**
benchmark it natively (see §6).

---

## 4. The WASM boundary

### What WebAssembly is, briefly

WASM is a portable binary format that runs in the browser at near-native speed.
It's not JavaScript — it's a bytecode the engine compiles to. It has no direct
DOM access; JS loads it as a module and calls its exported functions, passing
data across a narrow boundary.

### The engine's public API

```rust
// chess-engine/src/lib.rs
#[wasm_bindgen]
pub struct ChessEngine { ... }

#[wasm_bindgen]
impl ChessEngine {
    // constructor — one engine per game (keeps TT / killers / history between moves)
    pub fn new() -> Self

    // BLOCKING search: think up to `budget_ms` (0 → default 10s) or `max_depth`,
    // return the chosen move as a UCI string. This is the normal "bot to move" call.
    pub fn find_best_move(&mut self, fen: &str, budget_ms: f64, max_depth: u8) -> String

    // COOPERATIVE search: begin_search() primes an iterative-deepening run, then
    // step() is called repeatedly, each returning a StepResult (uci + depth + score).
    // Lets the worker yield between depths so it can stream a live "best line / hint"
    // and stay cancellable without freezing.
    pub fn begin_search(&mut self, fen: &str, step_budget_ms: f64, max_depth: u8)
    pub fn step(&mut self) -> StepResult

    // Easy mode: a seeded (reproducible) legal random move instead of a real search.
    pub fn random_move(&mut self, fen: &str, seed: u32) -> String

    pub fn register_position(&mut self, fen: &str)   // feed threefold-repetition history
    pub fn new_game(&mut self)                        // reset killers/history, bump TT generation
}
```

`#[wasm_bindgen]` on a `pub fn` exposes it as a JS function. Only simple types
cross the boundary without serialisation — **strings, ints, bools** (and small
`#[wasm_bindgen]` structs with getters, like `StepResult`). No arbitrary structs.
That's the whole reason the contract is "FEN in, UCI out".

> **Difficulty is driven from the frontend**, not baked into Rust: the worker
> passes `max_depth` and `budget_ms` (Easy also routes through `random_move` for
> the "human-like, beatable" requirement). The engine itself just honours whatever
> depth/time budget it's given.

### Building it

`wasm-pack build --target web` (run in `chess-engine/`, orchestrated by the
Makefile) produces:

```
pkg/
├── chess_engine_bg.wasm   # the binary
├── chess_engine.js        # generated JS glue (loads the wasm, encodes/decodes strings)
└── chess_engine.d.ts      # TS types
```

The binary is static — compiled once, not rebuilt on each start. On the frontend:

```js
import init, { ChessEngine } from "./wasm/chess_engine.js";
import wasmUrl from "./wasm/chess_engine_bg.wasm?url"; // ?url → Vite returns the URL, doesn't bundle it

await init(wasmUrl);     // load + initialise the module
const engine = new ChessEngine();
const move = engine.find_best_move("rnbqkbnr/.../w KQkq - 0 1");
```

### State that survives between moves

`ChessEngine` is created **once per game** inside the worker. Between moves it
keeps its transposition table (the opening is well-explored by move 5), its
killer moves and its history table — which is why later moves come back faster.

`new_game()` clears killers/history and *bumps the TT generation counter*
(marking old entries stale) instead of wiping the table, so future games still
benefit.

`register_position(fen)` **must** be called after every half-move (human *and*
bot) to feed the threefold-repetition history. Skip it and the engine can repeat
a position without realising.

---

## 5. The Web Worker

### Why a worker at all

A browser page runs JS on a single thread — UI included. A depth-12 search can
take seconds; on the main thread that would freeze the whole page, Babylon scene
and all. A **Web Worker** runs in its own thread, so the engine can think while
the UI stays responsive.

The trade-off: a worker can't touch the DOM. It communicates only by message
passing.

```
Main thread (UI)              Worker thread
┌─────────────────┐           ┌──────────────────────┐
│ React / Babylon │           │  chess.worker.ts     │
│                 │──postMsg─▶│  init WASM (once)    │
│                 │◀─postMsg──│  find_best_move(fen) │
└─────────────────┘           └──────────────────────┘
```

### The message API (from MDN)

| Call | Role |
|---|---|
| `new Worker(url, { type: "module" })` | create the worker once at startup. `type: "module"` is required for `import` to work inside it. |
| `worker.postMessage(data)` | main → worker (we send the FEN). |
| `self.onmessage = fn` | worker receives it (and calls the WASM). |
| `self.postMessage(data)` | worker → main (sends the move back). |
| `worker.onmessage = fn` | main receives the move. |
| `worker.terminate()` | kill the worker (handy when switching PvP ⇄ PvBot). |

Messages are **copied** via the structured-clone algorithm — strings are fine,
but you can't send functions or class instances. A FEN string is exactly the
right shape for this.

Errors inside a worker surface on the main thread, since the worker can't log to
the page console directly:

```ts
worker.onerror = (e: ErrorEvent) =>
  console.error("Worker error:", e.message, e.filename, e.lineno);
```

### The full move loop (vs bot)

```
Babylon click
  └─▶ React → HTTP POST /api/move  (server validates, ALWAYS)
        └─▶ response { fen }
              ├─ PvP : wait for the other player's move
              └─ PvBot : worker.postMessage({ fen })
                    └─▶ self.onmessage
                          ├─ await wasmReady (first call only)
                          ├─ engine.find_best_move(fen)   [Rust via WASM]
                          └─▶ self.postMessage({ move })
                                └─▶ worker.onmessage → React applies the move
```

---

## 6. Tests, Benchmarks & Profiling

The operational guide for **measuring** the engine: running the tests, benchmarking
node counts and NPS, profiling with flamegraphs, and a log of what optimisations
were tried and kept.

The golden rule for any engine change: **measure it.** A change that *looks* smarter
but searches more nodes is a regression. Lower nodes for the same depth = better move
ordering = more cutoffs = a stronger engine for a fixed time budget.

### 6.1 Running the tests

Plain `cargo test`/`cargo build` default to the host's native target — every real build
path (`wasm-pack build --target web`, `frontend/Dockerfile`) passes
`--target wasm32-unknown-unknown` explicitly, so there's no `.cargo/config.toml`
override forcing it by default.

```bash
cd chess-engine
wasm-pack test --node                        # the wasm_bindgen_test suite, in Node.js
wasm-pack test --node -- --include-ignored   # include the slow/ignored ones
cargo test                                    # fast native loop while developing (make bot-bench for the perf ones)
```

Tests live in `src/board/tests.rs` and `src/engine/tests.rs`, using
`wasm-bindgen-test` (`#[wasm_bindgen_test]` instead of `#[test]`). Very expensive
cases (e.g. `perft` at high depth) are marked `#[ignore]` so they don't blow up CI
but can still be run manually.

**What's covered**

| File | What it checks |
|---|---|
| `board/tests.rs` | apply/undo moves, king exposure (rook/bishop/knight/pawn), move generation (20 initial moves, stalemate), castling legality & rights, pawn rules, FEN parsing, check-blocking. |
| `engine/tests.rs` | perft depth 1–4 (20 / 400 / 8 902 / 197 281 nodes), material eval, move selection (grab an undefended piece, avoid bad trades, stalemate contempt, mate score). |

**Worth adding**

- **UCI format guard** — `find_best_move` returns `unwrap_or_default()`, which
  silently yields `""` on failure. Assert the output matches `[a-h][1-8][a-h][1-8][qrbn]?`.
- **`new_game` clears repetition history** — register a position twice, `new_game()`,
  register once more → count back to 1.
- **Threefold repetition** — register the same FEN three times, verify the engine
  scores it as a draw rather than playing on.
- **perft depth 5** as `#[ignore]` (4 865 609 nodes) — gold for validating any
  move-generation refactor.

### 6.2 Benchmarks (NPS)

Benchmarks run on the **native** target (`x86_64-unknown-linux-gnu`) to measure the
real CPU cost of the algorithm, independent of the WASM runtime. The headline metric
is **nodes per second (NPS)** — hardware-relative but directly comparable before/after
a change on the same machine.

`src/engine/bench.rs` (gated behind `#[cfg(test)]`) times `find_best_move` on a few
representative positions (`start`, `kiwipete`) and a `perft` sweep against known-correct
node counts. Run it with:

```bash
make bot-bench
```

which is just `cd chess-engine && cargo test bench_ --profile bench-native --target
x86_64-unknown-linux-gnu -- --nocapture --test-threads=1` (single-threaded so the two
tests' output doesn't interleave). `BENCH_MAX_DEPTH` (default 12) and
`BENCH_PERFT_DEPTH` (default 5) can be overridden via env.

One `SearchContext` (TT, killers, history) is allocated per position and reused across
depths — depth *N* benefits from the move ordering learned at depth *N-1*, same as the
real iterative deepening in `begin_iter`/`step_iter`, instead of researching cold every
time.

Sample output:

```
[bench] kiwipete  (max depth = 8)
    depth          ms              nodes total (normal/q)             nps     EBF    cut%
        1           1                    1_893 (48/1_845)       1_893_000    0.00    0.0%
        2           1                       242 (141/101)         242_000    2.94   94.0%
        3           3                 7_352 (2_182/5_170)       2_450_666   15.48   64.3%
        4           8                13_512 (4_942/8_570)       1_689_000    2.26   91.2%

[bench] perft d4 :        8ms |        197_281 nodes |     24_660_125 nps  OK
[bench] perft d5 :      212ms |      4_865_609 nodes |     22_950_985 nps  OK
```

`perft` is checked against the well-known node counts for the start position
(chessprogramming.org/Perft_Results) and prints a green `OK` / red `KO (expected N)` per
depth; a mismatch fails the test — it's the one true regression check on move generation.
There's no baseline/compare tooling for the search bench — save the output of a run
before your change (copy-paste, or `git stash` and re-run) and eyeball the delta.

**Metrics to watch**

| Metric | Meaning | Goal |
|---|---|---|
| nodes | total nodes searched | lower |
| q-nodes | nodes in quiescence search | lower |
| NPS | nodes per second | higher (raw engine speed) |
| EBF | effective branching factor | lower (ideal Alpha-Beta ≈ 1.41) |
| cut% | cutoffs / interior nodes (nodes where the move loop could actually prune — excludes depth-0 leaves that just hand off to quiescence) | higher (>30% is healthy) |

### 6.3 Flamegraphs — finding the hotspot

```bash
make bot-flamegraph
```

writes `chess-engine/flamegraph.svg` and opens it in `google-chrome` (falls back to
printing a clickable `file://` link if it isn't installed), profiling `find_best_move`
on the kiwipete position at depth 7 for 10s (override with `FLAMEGRAPH_DEPTH` /
`FLAMEGRAPH_SECS`). It's `src/bin/flamegraph_bench.rs`, using the `pprof` crate's
in-process sampler instead of `perf` — no kernel `perf_event_paranoid`/capabilities
needed, so it works the same on a laptop, in Docker, or in CI.

The `SearchContext` (its transposition table alone is 384MB) is allocated **once**
before the profiling loop and reused across iterations via `reset_game_context()`
(bumps the TT generation instead of reallocating) — allocating it inside the loop
used to burn ~45% of every profile on `malloc`/`memset` instead of the search itself.

A flamegraph is an SVG of where CPU time actually goes. The profiler samples the call
stack ~1000×/second and stacks the samples:

- **X axis** is *not* time — a block's **width** = share of total CPU spent in that
  function (itself + everything it calls).
- **Y axis** is stack depth — higher = closer to the code doing real work.

What you hunt for: **wide blocks near the top** — leaves that burn CPU without
delegating. Profile for ≥10s (fewer samples make the proportions meaningless). A chess
engine lives in one tight loop (generate moves → evaluate → sort → recurse); the
flamegraph over a deep search (depth 7–8 on kiwipete = millions of nodes) shows the
real proportions, and lets you check an optimisation actually *moved* the hotspot
rather than just exposing the next one.

Functions to keep an eye on:

| Function | Alert threshold | Likely fix |
|---|---|---|
| `move_gen::generate_moves` + `push_if_legal` | >50% | bitboards, magic numbers |
| `is_king_exposed` + `pin_detection` | >20% | incremental legality checks |
| `move_ordering::move_order_score` + `sort_unstable` | >15% | precomputed scores, MVV-LVA |
| `evaluator::evaluate` | >10% | simplify or cache the eval |
| `__memmove` / `memcpy` visible | — | pass `Board` by reference, not value |

### 6.4 Optimisation log — what was tried

A short record so we don't re-litigate the same experiments. Workflow: run `make
bot-bench` before, implement in `engine/`, run it again, keep the change if it
helps, revert and write down why if it doesn't.

**Kept**

- **MVV-LVA ordering in quiescence search** — qsearch generates a lot of nodes; trying
  the best captures first (victim×10 − attacker) causes more beta cutoffs, pruning
  whole branches. Clear win on both test positions.
- **Partial sort ("pick-best") in the main search** — instead of fully sorting the
  move list (`O(n log n)`), do one `O(n)` scan for the best move, try it, repeat.
  Alpha-Beta often cuts after move 1–2, so a full sort pays to order moves that are
  never tried. Win, especially at depth.

**Removed**

- **Static Exchange Evaluation (SEE)** in move ordering — the idea was to push losing
  captures (SEE < 0) below quiet moves and skip them in qsearch. It showed a large
  regression (+100% nodes on kiwipete). Either the implementation was incomplete, or
  the gain only shows up with the TT warmed across a real game. Shelved, not
  condemned — worth retrying once the rest is stable.

---

## 7. Current limitations & next steps

What's still rough today:

- **Dead GUI code** — the engine started life with an `egui`/`eframe` desktop
  GUI; some of those paths and deps (`chrono`, `serde`, `serde_json`) are still
  in `Cargo.toml` and should be stripped or gated behind
  `#[cfg(not(target_arch = "wasm32"))]`.
- **`register_position` not yet called from the worker** — repetition detection is
  wired on the Rust side (`register_position`) but `chess.worker.ts` doesn't call
  it after each half-move yet, so threefold-repetition draws aren't detected by the
  bot in-game.

> Time management is now wired: the worker passes `budgetMs` (default 10s) and
> `maxDepth` into `find_best_move` / `begin_search`, so the search is time-bounded
> and no longer always runs to `max_depth`.

Bigger wins on the table:

- **Bitboards** — replace the `8×8 Cell` array with 12 `u64` bitboards. Move
  generation collapses to bitwise ops; expect **5–10× more nodes/second** at the
  same depth, i.e. stronger play for the same time. It's a contained rewrite of
  `board/` and `board/moves/` — the search and evaluation layers only see the
  board through `generate_moves` / `apply_move` / `undo_move`, so they're
  untouched. (This is the planned `ChessGame` refactor.)
- **Static Exchange Evaluation (SEE)**, **pawn-structure / passed-pawn eval**,
  **mobility eval**, an **opening book**, and **pondering** (thinking on the
  opponent's clock) are all classic next gains — see §6 for how to validate each
  one before keeping it.
