// the bot's own move and the background hint search:
//   - "move": one-shot blocking search for the bot's move, bounded by budgetMs.
//   - "hint": streaming search: the worker replies with one "hint" response per iterative-deepening depth, so the UI
//      can override the shown hint as the search goes deeper. Cancelled implicitly by the next "move"/"reset", or explicitly by "cancel".
// Each hint request carries an `id`; the worker echoes it so the main thread can
// drop results from a hint it has already superseded.

export type WorkerRequest =
  | {
      type: "move";
      fen: string;
      budgetMs: number;
      maxDepth: number;
      temperature: number;
      seed: number;
    }
  | { type: "hint"; fen: string; maxDepth: number; stepBudgetMs: number; id: number }
  | { type: "cancel" }
  | { type: "reset" };

export type WorkerResponse =
  | { type: "move"; move: string; sampled: boolean }
  | {
      type: "hint";
      id: number;
      depth: number;
      move: string;
      score: number;
      done: boolean;
    };
