const DEBUG = import.meta.env.DEV;
const stamp = () => {
  const d = new Date();
  return (
    d.toTimeString().slice(0, 8) +
    "." +
    String(d.getMilliseconds()).padStart(3, "0")
  );
};
export const dlog = (...a: unknown[]) => {
  if (DEBUG) console.log("%c[game]", "color:#0ea5e9", stamp(), ...a);
};

export const CASTLE_ROOK: Record<string, { from: string; to: string }> = {
  e1g1: { from: "h1", to: "f1" },
  e1c1: { from: "a1", to: "d1" },
  e8g8: { from: "h8", to: "f8" },
  e8c8: { from: "a8", to: "d8" },
};

export const INIT_BOARD: Record<string, string> = {
  a8: "r", b8: "n", c8: "b", d8: "q", e8: "k", f8: "b", g8: "n", h8: "r",
  a7: "p", b7: "p", c7: "p", d7: "p", e7: "p", f7: "p", g7: "p", h7: "p",
  a2: "P", b2: "P", c2: "P", d2: "P", e2: "P", f2: "P", g2: "P", h2: "P",
  a1: "R", b1: "N", c1: "B", d1: "Q", e1: "K", f1: "B", g1: "N", h1: "R",
};

export const HINT_MAX_DEPTH = 12;
export const HINT_STEP_BUDGET_MS = 1500;
export const BOT_MIN_THINK_MS = 1200;
export const DRAW_OFFER_MS = 10000;

export type Difficulty = "veryEasy" | "easy" | "medium" | "hard";

export const DIFFICULTY: Record<
  Difficulty,
  { maxDepth: number; maxBudgetMs: number; temperature: number }
> = {
  veryEasy: { maxDepth: 1, maxBudgetMs: 1000, temperature: 120 },
  easy: { maxDepth: 3, maxBudgetMs: 2000, temperature: 70 },
  medium: { maxDepth: 5, maxBudgetMs: 5000, temperature: 25 },
  hard: { maxDepth: 10, maxBudgetMs: 15000, temperature: 0 },
};

export type Clock = { selfMs: number; oppMs: number; incMs: number };

export function currentClock(): Clock | null {
  return null;
}

const MOVES_TO_GO = 30;

export function computeBudgetMs(clock: Clock | null, maxBudgetMs: number): number {
  if (!clock) return maxBudgetMs;
  const budget = clock.selfMs / MOVES_TO_GO + clock.incMs * 0.8;
  const clamped = Math.max(200, Math.min(budget, clock.selfMs * 0.5));
  return maxBudgetMs > 0 ? Math.min(clamped, maxBudgetMs) : clamped;
}

export function boardToFen(
  board: Record<string, string>,
  turn: string,
  castling: string,
  enPassant: string,
  halfmove: number,
  fullmove: number,
): string {
  let fen = "";
  for (let rank = 8; rank >= 1; rank--) {
    let empty = 0;
    for (const file of "abcdefgh") {
      const piece = board[`${file}${rank}`];
      if (piece) {
        if (empty) {
          fen += empty;
          empty = 0;
        }
        fen += piece;
      } else {
        empty++;
      }
    }
    if (empty) fen += empty;
    if (rank > 1) fen += "/";
  }
  return `${fen} ${turn} ${castling} ${enPassant} ${halfmove} ${fullmove}`;
}

// Parse a FEN placement field into the { square: pieceCode } map boardRef uses.
export function fenToBoard(fen: string): Record<string, string> {
  const board: Record<string, string> = {};
  const rows = fen.split(" ")[0].split("/");
  const files = "abcdefgh";
  for (let r = 0; r < 8; r++) {
    const rank = 8 - r;
    let file = 0;
    for (const ch of rows[r]) {
      if (ch >= "1" && ch <= "9") file += parseInt(ch, 10);
      else board[`${files[file++]}${rank}`] = ch;
    }
  }
  return board;
}
