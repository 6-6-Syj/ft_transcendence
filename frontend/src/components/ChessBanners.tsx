import { type Difficulty } from "../babylon/useChessGame";
import { ParchmentPanel, TavernButton } from "./UIChessComponents";

export function ChooseSideBanner({
  onChoose,
}: {
  onChoose: (isWhite: boolean) => void;
}): JSX.Element {
  return (
    <ParchmentPanel
      outerClassName="z-20"
      innerClassName="gap-5 sm:gap-10 px-6 sm:px-24 py-8 sm:py-16 max-w-[92vw]"
    >
      <div className="flex items-center gap-4">
        <span className="text-[18px] sm:text-[30px] text-tavern-brass">⚜</span>
        <span
          className="text-[32px] sm:text-[56px] leading-none text-tavern-brown font-bold tracking-[0.04em]"
          style={{ textShadow: "0 1px 0 rgba(255,248,225,0.55)" }}
        >
          Choose Your Side
        </span>
        <span className="text-[18px] sm:text-[30px] text-tavern-brass">⚜</span>
      </div>
      <div className="h-px w-48 sm:w-72 bg-tavern-divider/50" />
      <div className="flex gap-4 sm:gap-8">
        <button
          onClick={() => onChoose(false)}
          className="group flex flex-col items-center gap-2 sm:gap-4 px-8 sm:px-16 py-5 sm:py-9 rounded-lg border-2 border-tavern-ink font-tavern cursor-pointer transition-all duration-200 hover:scale-105 hover:border-tavern-gold"
          style={{
            background: "linear-gradient(160deg, #2e2016 0%, #1a1208 100%)",
            boxShadow:
              "0 4px 16px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,220,150,0.08)",
          }}
        >
          <span className="text-[60px] sm:text-[96px] leading-none transition-transform duration-200 group-hover:scale-110 text-tavern-gold-light">
            ♚
          </span>
          <span className="text-[22px] sm:text-[32px] text-parchment font-bold">
            Blacks
          </span>
        </button>
        <button
          onClick={() => onChoose(true)}
          className="group flex flex-col items-center gap-2 sm:gap-4 px-8 sm:px-16 py-5 sm:py-9 rounded-lg border-2 border-parchment-dark font-tavern cursor-pointer transition-all duration-200 hover:scale-105 hover:border-tavern-brass"
          style={{
            background: "linear-gradient(160deg, #f7f0e0 0%, #e8d9b4 100%)",
            boxShadow:
              "0 4px 16px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.6)",
          }}
        >
          <span className="text-[60px] sm:text-[96px] leading-none transition-transform duration-200 group-hover:scale-110 text-tavern-black">
            ♔
          </span>
          <span className="text-[22px] sm:text-[32px] text-tavern-brown font-bold">
            Whites
          </span>
        </button>
      </div>
    </ParchmentPanel>
  );
}

export function ChooseDifficultyBanner({
  onChoose,
}: {
  onChoose: (d: Difficulty) => void;
}): JSX.Element {
  const options: { key: Difficulty; label: string }[] = [
    { key: "veryEasy", label: "Very Easy" },
    { key: "easy", label: "Easy" },
    { key: "medium", label: "Medium" },
    { key: "hard", label: "Hard" },
  ];
  return (
    <ParchmentPanel
      outerClassName="z-20"
      innerClassName="gap-5 sm:gap-10 px-6 sm:px-24 py-8 sm:py-16 max-w-[92vw]"
    >
      <div className="flex items-center gap-4">
        <span className="text-[18px] sm:text-[30px] text-tavern-brass">⚜</span>
        <span
          className="text-[32px] sm:text-[56px] leading-none text-tavern-brown font-bold tracking-[0.04em]"
          style={{ textShadow: "0 1px 0 rgba(255,248,225,0.55)" }}
        >
          Choose Difficulty
        </span>
        <span className="text-[18px] sm:text-[30px] text-tavern-brass">⚜</span>
      </div>
      <div className="h-px w-48 sm:w-72 bg-tavern-divider/50" />
      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 min-[1920px]:grid-cols-4 gap-3 sm:gap-6 w-full">
        {options.map((o) => (
          <button
            key={o.key}
            onClick={() => onChoose(o.key)}
            className="group flex flex-col items-center justify-center gap-1 sm:gap-2 w-full px-8 sm:px-12 py-4 sm:py-8 rounded-lg border-2 border-tavern-ink font-tavern cursor-pointer transition-all duration-200 hover:scale-105 hover:border-tavern-gold"
            style={{
              background: "linear-gradient(160deg, #2e2016 0%, #1a1208 100%)",
              boxShadow:
                "0 4px 16px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,220,150,0.08)",
            }}
          >
            <span className="text-[22px] sm:text-[32px] text-parchment text-center whitespace-nowrap font-bold">
              {o.label}
            </span>
          </button>
        ))}
      </div>
    </ParchmentPanel>
  );
}

const CONNECTION_TEXT = {
  loading: "Entering the tavern",
  waiting_opponent: "Waiting for your opponent",
  opponent_gone: "Opponent lost connection",
} as const;

// Covers the board until both players are in: scene loading (both modes), then
// the opponent's own loading, then a drop mid-game (PvP only).
export function ConnectionBanner({
  stage,
  secsLeft,
  outcome,
}: {
  stage: keyof typeof CONNECTION_TEXT;
  secsLeft: number | null;
  outcome: "cancel" | "forfeit" | null;
}): JSX.Element {
  // Every countdown is backed by a real 30s server timer, so they say what
  // actually happens when they hit zero.
  const countdown =
    secsLeft === null || outcome === null
      ? null
      : outcome === "forfeit"
        ? `Forfeit in ${secsLeft}s`
        : `Match cancelled in ${secsLeft}s`;
  return (
    <ParchmentPanel
      dark
      outerClassName="z-10"
      innerClassName="gap-5 px-10 sm:px-16 py-8 sm:py-10 max-w-[92vw]"
    >
      <span className="text-[44px] sm:text-[64px] leading-none text-tavern-gold-light">
        ♜
      </span>
      <span
        className="text-[20px] sm:text-[28px] leading-none text-tavern-gold-light text-center font-semibold"
        style={{ textShadow: "0 1px 0 rgba(0,0,0,0.5)" }}
      >
        {CONNECTION_TEXT[stage]}
        <span className="dot">.</span>
        <span className="dot">.</span>
        <span className="dot">.</span>
      </span>
      <div className="h-px w-40 sm:w-56 bg-tavern-gold/30" />
      <div className="w-5 h-5 border-2 border-tavern-gold/70 border-t-transparent rounded-full animate-spin" />
      {countdown && (
        <span className="text-[12px] sm:text-[14px] text-tavern-gold-light/60 tabular-nums font-ui">
          {countdown}
        </span>
      )}
    </ParchmentPanel>
  );
}

const CANCELLED_TEXT: Record<string, { title: string; detail: string }> = {
  ready_timeout: {
    title: "Match cancelled",
    detail: "Your opponent never finished loading the board.",
  },
  opponent_left: {
    title: "Match cancelled",
    detail: "Your opponent left before the game started.",
  },
  /*
    Reached by refreshing onto a game whose row is gone. A cancelled game and an
    id that never existed look the same from here, so this stays true of both
    rather than claiming a cancellation that may not have happened.
  */
  game_gone: {
    title: "Game unavailable",
    detail: "This game no longer exists.",
  },
};

// The match was dropped before it ever started, so there is no result to show.
export function GameCancelledBanner({
  reason,
  onBack,
}: {
  reason: string;
  onBack: () => void;
}): JSX.Element {
  const text = CANCELLED_TEXT[reason] ?? CANCELLED_TEXT.game_gone;
  return (
    <ParchmentPanel
      dark
      outerClassName="z-10"
      innerClassName="gap-5 px-10 sm:px-16 py-8 sm:py-10 max-w-[92vw]"
    >
      <span
        className="text-[22px] sm:text-[32px] leading-none text-tavern-gold-light text-center font-bold"
        style={{ textShadow: "0 1px 0 rgba(0,0,0,0.5)" }}
      >
        {text.title}
      </span>
      <div className="h-px w-40 sm:w-56 bg-tavern-gold/30" />
      <span className="text-[13px] sm:text-[15px] text-tavern-gold-light/70 text-center font-ui">
        {text.detail}
      </span>
      <TavernButton
        onClick={onBack}
        className="px-6 sm:px-10 py-2 text-[15px] sm:text-[20px]"
      >
        ← Return
      </TavernButton>
    </ParchmentPanel>
  );
}

export function GameOverBanner({
  result,
  onBack,
}: {
  result: string;
  onBack: () => void;
}): JSX.Element {
  const blackWins = result.startsWith("Black");
  return (
    <ParchmentPanel
      dark={blackWins}
      outerClassName="z-10"
      innerClassName="gap-4 sm:gap-7 px-8 sm:px-20 py-6 sm:py-12 max-w-[92vw]"
    >
      <div className="flex items-center gap-3 sm:gap-5">
        <span
          className={`text-[18px] sm:text-[30px] ${blackWins ? "text-tavern-gold" : "text-tavern-brass"}`}
        >
          ⚜
        </span>
        <span
          className={`text-[30px] sm:text-[52px] leading-none font-bold ${blackWins ? "text-tavern-gold-light" : "text-tavern-brown"}`}
          style={{
            textShadow: blackWins
              ? "0 1px 0 rgba(0,0,0,0.5)"
              : "0 1px 0 rgba(255,248,225,0.55)",
          }}
        >
          {result}
        </span>
        <span
          className={`text-[18px] sm:text-[30px] ${blackWins ? "text-tavern-gold" : "text-tavern-brass"}`}
        >
          ⚜
        </span>
      </div>
      <span
        className={`text-[64px] sm:text-[110px] leading-none ${blackWins ? "text-tavern-gold-light" : "text-tavern-black"}`}
      >
        {blackWins ? "♚" : "♔"}
      </span>
      <div
        className={`h-px w-44 sm:w-64 ${blackWins ? "bg-tavern-gold/30" : "bg-tavern-divider/50"}`}
      />
      <TavernButton
        onClick={onBack}
        className="px-6 sm:px-10 py-2 text-[15px] sm:text-[20px]"
      >
        ← Return
      </TavernButton>
    </ParchmentPanel>
  );
}

export function CheckmateBanner({
  onContinue,
}: {
  onContinue: () => void;
}): JSX.Element {
  return (
    <div className="absolute inset-0 flex items-end justify-center pb-12 z-10 pointer-events-none">
      <div
        className="pointer-events-auto flex flex-col items-center gap-2 sm:gap-3 rounded-lg border-4 border-tavern-ink px-6 sm:px-14 py-4 sm:py-6 max-w-[92vw] font-tavern animate-[cm-rise_0.55s_cubic-bezier(0.22,1,0.36,1)_both]"
        style={{
          background:
            "radial-gradient(120% 120% at 50% 0%, #efe3c4 0%, #e2d0a4 55%, #c9b27c 100%)",
          boxShadow:
            "inset 0 0 22px rgba(90,60,20,0.35), 0 0 60px rgba(224,152,58,0.35), 0 12px 40px rgba(0,0,0,0.6)",
        }}
      >
        <div className="flex items-center gap-3 sm:gap-5">
          <span className="text-[18px] sm:text-[26px] text-tavern-brass">⚜</span>
          <span
            className="text-[28px] sm:text-[40px] leading-none text-tavern-brown font-bold"
            style={{ textShadow: "0 1px 0 rgba(255,248,225,0.55)" }}
          >
            Checkmate
          </span>
          <span className="text-[18px] sm:text-[26px] text-tavern-brass">⚜</span>
        </div>
        <div className="h-px w-24 sm:w-32 bg-tavern-divider/50" />
        <TavernButton
          onClick={onContinue}
          className="px-6 sm:px-10 py-1.5 text-[15px] sm:text-[19px]"
        >
          Continue
        </TavernButton>
      </div>
    </div>
  );
}
