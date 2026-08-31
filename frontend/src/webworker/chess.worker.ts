// Message protocol — see ./types.ts.
//   { type: "move", fen, budgetMs } → blocking search, reply { type: "move", move }
//   { type: "hint", fen, maxDepth, id } → streaming search, reply one
//                                          { type: "hint", … } per depth
//   { type: "cancel" }               → cancel the in-flight hint
//   { type: "reset" }                → new game
//
//docs :
// https://developer.mozilla.org/fr/docs/Web/API/Window/postMessage

import init, { ChessEngine } from "../wasm/chess_engine.js";
import wasmUrl from "../wasm/chess_engine_bg.wasm?url";
import type { WorkerRequest, WorkerResponse } from "./types.js";

let engine: ChessEngine | null = null;

const wasmReady = init({ module_or_path: wasmUrl }).then(() => {
  engine = new ChessEngine();
});

const DEBUG = import.meta.env.DEV;
const stamp = () => {
  const d = new Date();
  return (
    d.toTimeString().slice(0, 8) +
    "." +
    String(d.getMilliseconds()).padStart(3, "0")
  );
};
const dlog = (...a: unknown[]) => {
  if (DEBUG) console.log("%c[worker]", "color:#8b5cf6", stamp(), ...a);
};

let hintGen = 0;

// A macrotask yield: unlike a microtask, it lets queued postMessage events (a
// "cancel"/"move" from the main thread) run between two search depths
const yieldToEventLoop = () => new Promise<void>((res) => setTimeout(res, 0));

async function runHint(
  fen: string,
  maxDepth: number,
  stepBudgetMs: number,
  id: number,
): Promise<void> {
  if (!engine) return;
  const gen = ++hintGen;
  engine.begin_search(fen, stepBudgetMs, maxDepth);
  dlog(`hint ▶ start maxDepth=${maxDepth} stepBudget=${stepBudgetMs}ms`);
  let last = 0;
  for (;;) {
    if (gen !== hintGen) {
      dlog(`hint ✕ cancelled after d${last}`);
      return;
    }
    const r = engine.step();
    const msg: WorkerResponse = {
      type: "hint",
      id,
      depth: r.depth,
      move: r.uci,
      score: r.score,
      done: r.done,
    };
    r.free();
    last = msg.depth;
    dlog(
      `hint   d${msg.depth} ${msg.move} score=${msg.score}${msg.done ? " ✔ final" : ""}`,
    );
    self.postMessage(msg);
    if (msg.done) return;
    await yieldToEventLoop();
  }
}

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  if (!engine) await wasmReady;
  const data = e.data;

  switch (data.type) {
    case "reset":
      dlog("reset ▶ new_game");
      hintGen++;
      engine!.new_game();
      return;

    case "cancel":
      hintGen++;
      return;

    case "move": {
      hintGen++;
      const sampled = data.temperature > 0;
      dlog(
        `move ▶ start depth≤${data.maxDepth} budget=${data.budgetMs === 0 ? "default(10s)" : data.budgetMs + "ms"} temp=${data.temperature}`,
      );
      const move = engine!.find_best_move_weighted(
        data.fen,
        data.budgetMs,
        data.maxDepth,
        data.temperature,
        data.seed,
      );
      dlog(`move ✔ ${move}${sampled ? " (sampled)" : ""}`);
      self.postMessage({
        type: "move",
        move,
        sampled,
      } satisfies WorkerResponse);
      return;
    }

    case "hint":
      await runHint(data.fen, data.maxDepth, data.stepBudgetMs, data.id);
      return;
  }
};
