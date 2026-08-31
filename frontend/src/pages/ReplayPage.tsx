import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useChessGame } from "../babylon/useChessGame";
import { getReplay, type ReplayData } from "../api/replay";
import { TavernButton } from "../components/UIChessComponents";

const EMPTY: string[] = [];

const navBtnStyle =
  "text-[clamp(10px,2.6vmin,13px)] py-[clamp(2px,0.7vmin,5px)] px-[clamp(6px,1.7vmin,12px)]";
const cornerBtnStyle =
  "text-[clamp(10px,2.8vmin,14px)] py-[clamp(3px,0.9vmin,6px)] px-[clamp(8px,2vmin,16px)]";

export const ReplayPage = () => {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { accessToken } = useAuth();
  const [replayData, setReplayData] = useState<ReplayData | null>(null);
  const [replayError, setReplayError] = useState<string | null>(null);
  const [currentMoveIndex, setCurrentMoveIndex] = useState<number>(0);
  const windowRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) windowRef.current?.requestFullscreen();
    else document.exitFullscreen();
  };

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const [idle, setIdle] = useState(false);

  useEffect(() => {
    if (!isFullscreen) {
      setIdle(false);
      return;
    }
    let timer: number;
    const wake = () => {
      setIdle((prev) => (prev ? false : prev));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), 5000);
    };
    const events = ["pointermove", "pointerdown", "keydown", "wheel"];
    events.forEach((e) => window.addEventListener(e, wake, { passive: true }));
    wake();
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, wake));
    };
  }, [isFullscreen]);

  const controlsHidden = isFullscreen && idle;
  const fade = `transition-opacity duration-500 ${
    controlsHidden ? "opacity-0 pointer-events-none" : "opacity-100"
  }`;

  const { canvasRef } = useChessGame({
    mode: "replay",
    fens: replayData?.fen ?? EMPTY,
    moves: replayData?.moves ?? EMPTY,
    index: currentMoveIndex,
  });

  useEffect(() => {
    if (!accessToken || !gameId) return;

    const parsedGameId = Number(gameId);
    if (!Number.isInteger(parsedGameId) || parsedGameId <= 0) {
      setReplayData(null);
      setReplayError("Invalid replay ID");
      return;
    }

    let cancelled = false;
    setReplayError(null);

    getReplay(parsedGameId, accessToken)
      .then((data) => {
        if (cancelled) return;
        setReplayError(null);
        setReplayData(data);
        setCurrentMoveIndex(0);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setReplayData(null);
        setReplayError(
          err instanceof Error ? err.message : "Unable to load the replay.",
        );
      });

    return () => {
      cancelled = true;
    };
  }, [accessToken, gameId]);

  const maxIndex = replayData ? replayData.fen.length - 1 : 0;

  const firstMove = () => setCurrentMoveIndex(0);
  const prevMove = () => setCurrentMoveIndex((i) => Math.max(i - 1, 0));
  const nextMove = () => setCurrentMoveIndex((i) => Math.min(i + 1, maxIndex));
  const lastMove = () => setCurrentMoveIndex(maxIndex);

  return (
    <div className="h-screen bg-tavern-bg text-tavern-cream flex flex-col items-center p-5">
      <div className="w-full max-w-[80vh] min-[1400px]:max-w-[1400px] flex justify-between items-center mb-4">
        <TavernButton onClick={() => navigate(-1)} className={cornerBtnStyle}>
          ← Back
        </TavernButton>
        <div className="text-center font-tavern">
          <h2 className="text-lg sm:text-2xl font-bold text-parchment tracking-[0.03em]">
            {replayData ? `${replayData.whiteUsername} vs ${replayData.blackUsername}` : "Replay"}
          </h2>
          <span className="text-xs sm:text-sm text-tavern-gold/70">
            {replayData ? `Result: ${replayData.result}` : "Loading…"}
          </span>
        </div>
        <div className="w-20" />
      </div>

      <div ref={windowRef} className={`relative w-full max-w-[80vh] aspect-square min-[1400px]:max-w-[1400px] min-[1400px]:aspect-auto min-[1400px]:h-[78vh] rounded-lg overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.6)] bg-[#1a1a1a]${controlsHidden ? " cursor-none" : ""}`}>
        <canvas ref={canvasRef} className="w-full h-full block touch-none" />
        {!replayData && !replayError && (
          <div className="absolute inset-0 flex items-center justify-center bg-tavern-black/60 text-tavern-gold-light font-tavern font-semibold">
            Loading archive...
          </div>
        )}

        {replayError && (
          <div
            className="absolute inset-0 flex items-center justify-center p-6 text-center"
            style={{
              background:
                "radial-gradient(ellipse at center, rgba(10,6,2,0.82) 0%, rgba(0,0,0,0.93) 100%)",
            }}
          >
            <div
              className="flex flex-col items-center gap-5 max-w-md rounded-xl border-4 border-tavern-ink px-10 py-8 font-tavern animate-[cm-rise_0.5s_cubic-bezier(0.22,1,0.36,1)_both]"
              style={{
                background:
                  "radial-gradient(120% 120% at 50% 0%, #2e2016 0%, #1a1208 100%)",
                boxShadow:
                  "inset 0 0 30px rgba(0,0,0,0.5), 0 0 80px rgba(100,70,20,0.2), 0 20px 60px rgba(0,0,0,0.8)",
              }}
            >
              <div className="flex items-center gap-3">
                <span className="text-[22px] text-tavern-gold">⚜</span>
                <h3
                  className="text-[28px] leading-none text-tavern-gold-light font-bold"
                  style={{ textShadow: "0 1px 0 rgba(0,0,0,0.5)" }}
                >
                  Replay unavailable
                </h3>
                <span className="text-[22px] text-tavern-gold">⚜</span>
              </div>
              <div className="h-px w-40 bg-tavern-gold/30" />
              <p className="text-[15px] text-tavern-gold-light/70 font-ui">
                {replayError}
              </p>
              <TavernButton
                type="button"
                onClick={() => navigate("/dashboard", { replace: true })}
                className="px-6 py-2 text-[17px]"
              >
                ← Back to the dashboard
              </TavernButton>
            </div>
          </div>
        )}

        <TavernButton
          onClick={toggleFullscreen}
          className={`absolute top-2 left-2 sm:top-3 sm:left-3 z-30 ${cornerBtnStyle} ${fade}`}
        >
          {isFullscreen ? "⤢ Exit" : "⛶ Fullscreen"}
        </TavernButton>

        <div
          className={`absolute bottom-1 sm:bottom-2 left-1/2 -translate-x-1/2 z-30 flex items-center justify-center rounded-lg border-2 border-tavern-ink gap-[clamp(2px,0.9vmin,8px)] p-[clamp(3px,0.9vmin,8px)] ${fade}`}
          style={{
            background: "linear-gradient(160deg, #2e2016 0%, #1a1208 100%)",
            boxShadow:
              "0 4px 16px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,220,150,0.08)",
          }}
        >
          <TavernButton onClick={firstMove} disabled={currentMoveIndex === 0} className={navBtnStyle}>
            ⏪
          </TavernButton>
          <TavernButton onClick={prevMove} disabled={currentMoveIndex === 0} className={navBtnStyle}>
            ◀
          </TavernButton>

          <span className="text-center text-parchment tabular-nums font-tavern font-bold text-[clamp(11px,3vmin,17px)] min-w-[clamp(40px,11vmin,64px)]">
            {currentMoveIndex} / {maxIndex}
          </span>

          <TavernButton onClick={nextMove} disabled={currentMoveIndex === maxIndex} className={navBtnStyle}>
            ▶
          </TavernButton>
          <TavernButton onClick={lastMove} disabled={currentMoveIndex === maxIndex} className={navBtnStyle}>
            ⏩
          </TavernButton>
        </div>
      </div>
    </div>
  );
};