# Bot Difficulty — Root Softmax Sampling

How the four difficulty levels of the AI opponent are implemented. This is a
companion to [`chess-engine.md`](./chess-engine.md) (the engine end to end); read that
first for minimax, alpha-beta, the transposition table (TT), iterative deepening
and the WASM/Web-Worker boundary.

---

## 1. What we wanted to fix

The engine is strong. Making it *weaker* on demand is the whole point of the
difficulty selector. The previous approach was **binary noise**: on the easy
levels the worker rolled a dice and, with some probability, replaced the search
with a *fully random legal move* (`random_move`).

The problem is that a uniformly random move is decorrelated from the position: the
bot alternated between perfect play and catastrophic blunders (hanging its queen
for nothing). That feels erratic and unnatural — a human beginner plays
*plausible but imperfect* moves, not random ones.

Cutting the search depth alone doesn't solve it either. A shallow bot isn't weak
so much as **blind**: it plays confidently into a two-move tactic and drops its
queen to something it simply never looked at. Both naive knobs produce the same
failure — occasional catastrophe — just for opposite reasons. Depth stays useful
as a *secondary* knob (see §3), but it can't be the one that shapes the level.

Goal for this change:

- Replace the "perfect-or-random" behaviour with a **natural, plausible**
  weakness.
- Spread the levels over a **wide gradient** (true beginner → hard to beat).
- Keep the hardest level exactly the full-strength engine.

---

## 2. The approach: root softmax sampling

Instead of "sometimes throw the search away", every level still runs a real
search — we just change **how the final move is picked at the root**.

`find_move_weighted` (in `engine/minimax.rs`), exposed to JS as
`ChessEngine::find_best_move_weighted`, does:

1. **Score every root move** at the target depth with a *full window*
   (`alpha = i32::MIN`, `beta = i32::MAX`). At the root, siblings don't narrow
   each other's α/β, so each move gets an accurate score rather than just an
   alpha-beta bound. Scores are flipped to the side-to-move's point of view so
   that higher always means "better for the bot".
2. **Softmax over the scores**, relative to the best move:

   ```
   weight_i = exp((score_i − best) / T)
   ```

   The exponent is always ≤ 0 (so it can't overflow), and the best move always
   has weight 1.
3. **Sample** one move from that distribution with a tiny xorshift PRNG seeded
   from JS (`Math.random()` → `u32`, a fresh seed per move, so two games differ).

`T` is the **temperature**, in centipawns (pawn = 100), so it reads on the same
scale as the evaluation.

### Why this is "natural"

A move that hangs a piece scores hundreds of centipawns below the best, so its
`exp((score − best) / T)` weight is tiny *even at a high temperature*. The bot
therefore drifts toward **mediocre** moves, not **catastrophic** ones.

The decisive property is that the weight decays **exponentially**, not linearly,
in the score gap. Weight of a move relative to the best one, at each shipped
temperature:

| Move quality vs best | score gap | T = 120 (veryEasy) | T = 70 (easy) | T = 25 (medium) |
|---|---|---|---|---|
| equal | 0 | 1.0 | 1.0 | 1.0 |
| ~½ pawn worse | −50 | 0.66 | 0.49 | 0.14 |
| ~1 pawn worse | −100 | 0.43 | 0.24 | 0.02 |
| ~2 pawns worse | −200 | 0.19 | 0.06 | 1 / 2 981 |
| lost minor piece | −300 | 0.08 | 0.01 | 1 / 162 755 |
| lost rook | −500 | 0.02 | 1 / 1 265 | ~0 |
| lost queen | −900 | 1 / 1 808 | 1 / 383 518 | ~0 |

Read the easy column: near-best moves stay genuinely in play (a half-pawn
inaccuracy is picked about half as often as the best move), while hanging the
queen is ~380 000× less likely. That gap between "hesitates between two decent
moves" and "never blunders a queen" is the whole design, and it comes from the
exponential — a linear weighting could not separate the two.

Forced mates (score ~±1 000 000) dominate the sum, so the bot still finds and
plays them — sampling never makes it miss a mate in 1.

### `T = 0` is the full-strength engine

`find_best_move_weighted` short-circuits when `temperature <= 0` and calls the
normal `find_best_move` (plain argmax). So **hard is byte-for-byte the existing
engine** and pays no sampling cost. Only the weakened levels take the sampling
path.

---

## 3. The levels

The mapping lives in one frontend table, `DIFFICULTY` in
`frontend/src/babylon/useChessGame.ts`:

| Level | maxDepth | budget | temperature |
|---|---|---|---|
| veryEasy | 1 | 1 s | 120 |
| easy | 3 | 2 s | 70 |
| medium | 5 | 5 s | 25 |
| hard | 10 | 15 s | 0 (argmax) |

Three independent knobs shape each level:

- **maxDepth** — how far the search looks. Shallow depth alone already weakens
  play (the bot misses tactics beyond the horizon).
- **maxBudgetMs** — the thinking-time cap (also modulated by the game clock via
  `computeBudgetMs`, currently a no-op because there is no clock wired in).
- **temperature** — how far, and how often, the final pick drifts from the best
  move.

These are **starting values** — the whole difficulty curve is retuned by editing
this single table, no engine rebuild needed for the numbers (a rebuild is only
needed for the Rust code itself).

---

## 4. Interaction with the hint's shared TT

The same `ChessEngine` instance also drives the **move hint** shown to the human
player, and both the hint and the bot's own search share one transposition table
(the single `ctx` on the engine). A fair question when adding a real search on the
weak levels: *does this pollute the hint?*

It does not, and the sharing already existed before this change (medium/hard
already searched on the shared TT). The reasons it stays safe:

- **The TT stores only objective scores/bounds, never the temperature.** Sampling
  changes the *final pick*, not what is written to the table. So a weakened bot
  move never biases a later hint — the hint always surfaces the objectively best
  line it finds, even on veryEasy.
- **Entries are gated** by Zobrist key, a generation counter (bumped on
  `new_game`), and depth. A shallow entry written by a depth-1 bot move can't
  shortcut a deeper hint — a cutoff requires `entry.depth >= depth` — and gets
  overwritten by the deeper result (depth-preferred replacement).
- **Access is sequential.** One single-threaded Web Worker, and every in-flight
  hint is cancelled (`hintGen`) before a move search starts, so there is no race.

The one real difference from the old behaviour: `random_move` touched the TT not
at all (it did no search), whereas `find_best_move_weighted` runs a real search
and therefore *writes* entries. Those entries are correct and depth-tagged, so
this is additive (a warmer cache for the next hint/move), never corrupting.

To keep the extra work cheap, `find_best_move_weighted` first runs a normal
iterative-deepening pass (respecting the time budget and warming the TT), then
does the full-window root-scoring pass with the deadline cleared — the warm TT
makes that second pass fast.

---

## 5. Files touched

Engine (Rust — needs a wasm rebuild):

- `chess-engine/src/engine/minimax.rs` — new `find_move_weighted` (root scoring +
  softmax sampling).
- `chess-engine/src/lib.rs` — new `#[wasm_bindgen]` method `find_best_move_weighted`.

Frontend (TypeScript):

- `frontend/src/babylon/useChessGame.ts` — `DIFFICULTY` table now carries
  `temperature` (replaced `randomProb`); the move request sends `temperature` and
  a fresh `seed`.
- `frontend/src/webworker/chess.worker.ts` — the `"move"` handler calls
  `find_best_move_weighted` instead of the old random-or-search branch.
- `frontend/src/webworker/types.ts` — `WorkerRequest`/`WorkerResponse` updated
  (`temperature` + `seed` in, `sampled` flag back).

`random_move` is left in place on the engine (no longer used for the bot's move).

---

## 6. Rebuilding

The WASM is compiled inside `frontend/Dockerfile` and copied into
`frontend/src/wasm/` when the dev container starts. After changing the Rust,
regenerate the bindings by rebuilding the dev stack:

```bash
make dev-re
```

Until that rebuild runs, `frontend/src/wasm/chess_bot.d.ts` still describes the
old API, so a local `tsc` would not yet see `find_best_move_weighted`. The Docker
build regenerates the bindings before the frontend build, so the container is
always consistent.

---

## 7. Tuning notes

- Everything is driven by the one `DIFFICULTY` table — adjust `temperature` first,
  it's the most legible knob.
- Higher `T` = weaker and more varied; lower `T` = closer to best play; `T = 0`
  = full strength.
- Because `T` is in centipawns, sanity-check a value against the table in §2: a
  move `T` centipawns worse than the best has a relative weight of `1/e ≈ 0.37`.
- If a level feels *swingy* rather than *weak*, lower its `T` (fewer, smaller
  deviations) rather than its depth.
