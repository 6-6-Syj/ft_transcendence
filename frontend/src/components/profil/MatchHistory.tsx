import { useNavigate } from "react-router-dom";
import type { GameRecord } from "../../api/profile";

// Match history list — shared by the private profile (DataView) and the public
// one (UserProfilePage), hence the structural prop type instead of MyProfile.
export function MatchHistory({
  profile,
}: {
  profile: {
    id: number;
    gamesAsWhite: GameRecord[];
    gamesAsBlack: GameRecord[];
  };
}): JSX.Element {
  const navigate = useNavigate();

  // Finished PvP games only (bot games — where the opponent is ourselves —
  // are excluded).
  const matches = [
    ...profile.gamesAsWhite.map((g) => ({
      id: g.id,
      createdAt: g.createdAt,
      moves: g.moves.length,
      opponentId: g.blackId ?? null,
      opponentName: g.black?.username ?? null,
      outcome:
        g.result === "DRAW" ? "Draw" : g.result === "WHITE_WIN" ? "Win" : "Loss",
      finished: g.result !== "ONGOING",
    })),
    ...profile.gamesAsBlack.map((g) => ({
      id: g.id,
      createdAt: g.createdAt,
      moves: g.moves.length,
      opponentId: g.whiteId ?? null,
      opponentName: g.white?.username ?? null,
      outcome:
        g.result === "DRAW" ? "Draw" : g.result === "BLACK_WIN" ? "Win" : "Loss",
      finished: g.result !== "ONGOING",
    })),
  ]
    .filter((m) => m.finished && m.opponentId !== null && m.opponentId !== profile.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const wins = matches.filter((m) => m.outcome === "Win").length;
  const losses = matches.filter((m) => m.outcome === "Loss").length;
  const draws = matches.filter((m) => m.outcome === "Draw").length;

  return (
    <>
      <h3 className="mt-4 mb-2 text-[15px] text-tavern-gold-light">
        Match history ({matches.length})
      </h3>
      {matches.length === 0 ? (
        <p className="m-0 text-tavern-gold-light">No games played yet.</p>
      ) : (
        <>
          <div className="mb-2 text-[13px] text-tavern-gold-light">
            {wins}W · {losses}L · {draws}D
          </div>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {matches.map((m) => (
              <li
                key={m.id}
                className="grid grid-cols-[auto_auto_1fr_auto_auto] items-center gap-3 border-b border-tavern-divider/20 py-1.5 text-sm"
              >
                <span className="text-tavern-gold-light/70">{fmtDay(m.createdAt)}</span>
                <span className={outcomeClass(m.outcome)}>{m.outcome}</span>
                <span>vs {m.opponentName ?? "Unknown"}</span>
                <span className="text-tavern-gold-light/70">
                  {Math.ceil(m.moves / 2)} moves
                </span>
                <button
                  type="button"
                  className="rounded-md border border-tavern-divider/40 bg-tavern-ink/60 px-2.5 py-[3px] text-xs text-tavern-gold-light hover:bg-tavern-ink"
                  onClick={() => navigate(`/game/${m.id}/replay`)}
                >
                  ▶ Replay
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function fmtDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB");
}

function outcomeClass(outcome: string): string {
  const color =
    outcome === "Win"
      ? "text-tavern-success-light"
      : outcome === "Loss"
        ? "text-tavern-danger-light"
        : "text-tavern-gold-light";
  return `${color} min-w-[38px] font-bold`;
}
