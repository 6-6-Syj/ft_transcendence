import { useEffect, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { PromotionOverlay } from "../babylon/PromotionOverlay";
import { useChessGame, type GameConfig } from "../babylon/useChessGame";
import { useAuth } from "../context/AuthContext";
import { TimerChip } from "../components/GameTimers";
import { useGameClock } from "../hooks/useGameClock";
import {
  OfflineTag,
  PillButton,
  TavernButton,
  TAVERN_SURFACE,
} from "../components/UIChessComponents";
import {
  CheckmateBanner,
  ChooseDifficultyBanner,
  ChooseSideBanner,
  ConnectionBanner,
  GameCancelledBanner,
  GameOverBanner,
} from "../components/ChessBanners";

export function GamePage({ onBack }: { onBack: () => void }): JSX.Element {
  const { gameId } = useParams();
  const { user } = useAuth();
  const { whiteId } = (useLocation().state ?? {}) as { whiteId?: number };
  // A gameId in the URL always means PvP. whiteId (our color) may be missing when
  // the URL is opened directly or the router state was lost on back-navigation; in
  // that case we pass null and the hook resolves our side from the backend.
  const pvpConfig: GameConfig | null =
    gameId !== undefined && user
      ? {
          mode: "pvp",
          gameId: Number(gameId),
          playerIsWhite: whiteId !== undefined ? whiteId === user.id : null,
          myUserId: user.id,
        }
      : null;
  const isPvp = pvpConfig !== null;

  const {
    canvasRef,
    botThinking,
    canUndo,
    undoMove,
    hintPending,
    cameraMoved,
    setCameraMoved,
    promotionPending,
    gameOver,
    checkmatePending,
    gameEnding,
    playCheckmate,
    playerIsWhite,
    setPlayerIsWhite,
    difficulty,
    chooseDifficulty,
    onPromotionChoose,
    resetCamera,
    hintShown,
    toggleHint,
    resign,
    offerDraw,
    respondDraw,
    incomingDrawOffer,
    drawOfferSent,
    notice,
    opponentName,
    gameUnavailable,
    connectionStage,
    stageSecsLeft,
    stageOutcome,
    gameCancelled,
  } = useChessGame(pvpConfig ?? { mode: "bot" });

  // The PvP game in the URL is finished or not ours: leave the page.
  useEffect(() => {
    if (gameUnavailable) onBack();
  }, [gameUnavailable, onBack]);

  const windowRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);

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

  // name bars: opponent above the board, us below. PvP only,
  // hidden in fullscreen, and once our side + the opponent's name are known.
  const showNames =
    isPvp && !isFullscreen && playerIsWhite !== null && !!opponentName && !!user;

  // Freeze the clock once the game is over / ending, so it stops counting down.
  const { whiteTime, blackTime, activeColor } = useGameClock(!gameOver && !gameEnding);
  const clockReady = isPvp && playerIsWhite !== null && activeColor !== null;
  const myTime = playerIsWhite ? whiteTime : blackTime;
  const oppTime = playerIsWhite ? blackTime : whiteTime;
  const myActive = activeColor === (playerIsWhite ? "w" : "b");
  const oppActive = activeColor === (playerIsWhite ? "b" : "w");

  return (
    <div className="h-full bg-tavern-bg text-white flex flex-col items-center p-3 sm:p-5">
      {!isPvp && (
        <TavernButton
          onClick={onBack}
          className="self-start px-4 py-1.5 text-[15px]"
        >
          ← Back
        </TavernButton>
      )}
      {showNames && (
        <div className="w-full flex justify-center mt-2 mb-1.5">
          <div className="w-full max-w-[80vh] min-[1400px]:max-w-[1400px] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[17px] font-bold font-roboto">
                {opponentName}
              </span>
              {connectionStage === "opponent_gone" && (
                <OfflineTag secsLeft={stageSecsLeft} />
              )}
            </div>
            {clockReady && <TimerChip time={oppTime} active={oppActive} />}
          </div>
        </div>
      )}
      <div
        id="babylon-window"
        ref={windowRef}
        className={`w-full max-w-[80vh] aspect-square min-[1400px]:max-w-[1400px] min-[1400px]:aspect-auto min-[1400px]:h-[78vh] rounded-lg overflow-hidden shadow-[0_8px_32px_rgba(0,0,0,0.6)] relative${
          controlsHidden ? " cursor-none" : ""
        }`}
      >
        <canvas
          id="canvas"
          ref={canvasRef}
          className="w-full h-full block touch-none"
        />

        {isFullscreen && clockReady && !gameOver && !gameEnding && (
          <>
            <div className="pointer-events-none absolute z-30 flex items-center gap-2 top-2 left-1/2 -translate-x-1/2 min-[1400px]:top-[calc(50%-2.6rem)] min-[1400px]:left-auto min-[1400px]:right-3 min-[1400px]:translate-x-0">
              <span className="text-[13px] font-bold text-white/90 font-roboto">
                {opponentName}
              </span>
              {connectionStage === "opponent_gone" && (
                <OfflineTag secsLeft={stageSecsLeft} />
              )}
              <TimerChip time={oppTime} active={oppActive} />
            </div>
            <div className="pointer-events-none absolute z-30 flex items-center gap-2 bottom-2 left-1/2 -translate-x-1/2 min-[1400px]:bottom-[calc(50%-2.6rem)] min-[1400px]:left-auto min-[1400px]:right-3 min-[1400px]:translate-x-0">
              <span className="text-[13px] font-bold text-white/90 font-roboto">
                {user!.username}
              </span>
              <TimerChip time={myTime} active={myActive} />
            </div>
          </>
        )}

        <TavernButton
          onClick={toggleFullscreen}
          className={`absolute top-2 left-2 sm:top-3 sm:left-3 z-30 px-[clamp(8px,2vmin,16px)] py-[clamp(3px,0.9vmin,6px)] text-[clamp(10px,2.8vmin,14px)] ${fade}`}
        >
          {isFullscreen ? "⤢ Exit" : "⛶ Fullscreen"}
        </TavernButton>

        {!isPvp &&
          (difficulty === null ? (
            <ChooseDifficultyBanner onChoose={chooseDifficulty} />
          ) : (
            playerIsWhite === null && (
              <ChooseSideBanner onChoose={setPlayerIsWhite} />
            )
          ))}

        {gameCancelled ? (
          <GameCancelledBanner reason={gameCancelled} onBack={onBack} />
        ) : (
          // opponent_gone no longer blocks the board: the game continues (see the
          // OfflineTag next to the name), so only the loading/waiting stages show
          // the full-screen banner.
          connectionStage &&
          connectionStage !== "opponent_gone" && (
            <ConnectionBanner
              stage={connectionStage}
              secsLeft={stageSecsLeft}
              outcome={stageOutcome}
            />
          )
        )}

        {checkmatePending && !gameOver && (
          <CheckmateBanner onContinue={playCheckmate} />
        )}

        {gameOver && <GameOverBanner result={gameOver} onBack={onBack} />}

        {promotionPending && (
          <PromotionOverlay
            isWhite={promotionPending.isWhite}
            onChoose={onPromotionChoose}
          />
        )}

        {botThinking && (
          <div className="absolute top-3 left-0 right-0 flex justify-center pointer-events-none">
            <span
              className="flex items-center gap-2 px-5 py-2 rounded-md border border-tavern-edge text-tavern-cream text-[15px] font-tavern font-semibold"
              style={{
                ...TAVERN_SURFACE,
                boxShadow:
                  "inset 0 1px 0 rgba(255,220,150,0.25), 0 2px 8px rgba(0,0,0,0.5)",
              }}
            >
              Opponent is thinking<span className="dot">.</span>
              <span className="dot">.</span>
              <span className="dot">.</span>
            </span>
          </div>
        )}

        {!isPvp && playerIsWhite !== null && !gameOver && !gameEnding && (
          <div
            className={`absolute top-3 right-3 flex flex-wrap justify-end items-center gap-2 max-w-[calc(100%-1.5rem)] ${fade}`}
          >
            {hintPending && (
              <div className="w-4 h-4 border-2 border-white/60 border-t-transparent rounded-full animate-spin" />
            )}
            {canUndo && (
              <PillButton onClick={undoMove} disabled={botThinking}>
                ↶ Undo
              </PillButton>
            )}
            <PillButton
              onClick={toggleHint}
              variant={hintShown ? "active" : "neutral"}
            >
              {hintShown ? "Hide hint" : "Show hint"}
            </PillButton>
          </div>
        )}

        {isPvp && !gameOver && !gameEnding && (
          <div
            className={`absolute top-3 right-3 flex flex-wrap justify-end items-center gap-2 max-w-[calc(100%-1.5rem)] ${fade}`}
          >
            <PillButton onClick={offerDraw} disabled={drawOfferSent}>
              {drawOfferSent ? "Draw offered…" : "Offer draw"}
            </PillButton>
            {confirmResign ? (
              <>
                <span className="text-[11px] sm:text-[13px] text-white/90 font-ui">
                  Resign?
                </span>
                <PillButton
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setConfirmResign(false);
                    resign();
                  }}
                >
                  Yes
                </PillButton>
                <PillButton size="sm" onClick={() => setConfirmResign(false)}>
                  No
                </PillButton>
              </>
            ) : (
              <PillButton
                variant="danger"
                onClick={() => setConfirmResign(true)}
              >
                Resign
              </PillButton>
            )}
          </div>
        )}

        {incomingDrawOffer && !gameOver && (
          <div className="absolute top-16 left-0 right-0 flex justify-center z-20 pointer-events-none">
            <div
              className="pointer-events-auto flex items-center gap-3 px-5 py-3 rounded-lg border border-tavern-edge text-tavern-cream font-tavern"
              style={{
                ...TAVERN_SURFACE,
                boxShadow:
                  "inset 0 1px 0 rgba(255,220,150,0.25), 0 4px 12px rgba(0,0,0,0.5)",
              }}
            >
              <span className="text-[15px]">Opponent offers a draw</span>
              <button
                onClick={() => respondDraw(true)}
                className="rounded-md px-3 py-1 text-[13px] bg-[#15803d]/80 text-white border border-[#4ade80]/40 cursor-pointer font-ui"
              >
                Accept
              </button>
              <button
                onClick={() => respondDraw(false)}
                className="rounded-md px-3 py-1 text-[13px] bg-black/50 text-white/80 border border-white/30 cursor-pointer font-ui"
              >
                Decline
              </button>
            </div>
          </div>
        )}

        {notice && (
          <div className="absolute top-14 left-0 right-0 flex justify-center z-20 pointer-events-none">
            <span className="px-4 py-1.5 rounded-md bg-black/70 text-white/90 text-[13px] font-ui">
              {notice}
            </span>
          </div>
        )}

        {cameraMoved && !gameEnding && (
          <div
            className={`absolute bottom-3 left-0 right-0 flex justify-center pointer-events-none ${fade}`}
          >
            <TavernButton
              onClick={() => {
                resetCamera();
                setCameraMoved(false);
              }}
              className="pointer-events-auto px-5 py-2 text-[15px]"
            >
              ⌖ Recenter ⌖
            </TavernButton>
          </div>
        )}
      </div>
      {showNames && (
        <div className="w-full flex justify-center mt-1.5">
          <div className="w-full max-w-[80vh] min-[1400px]:max-w-[1400px] flex items-center justify-between gap-3">
            <span className="text-[17px] font-bold font-roboto">
              {user!.username}
            </span>
            {clockReady && <TimerChip time={myTime} active={myActive} />}
          </div>
        </div>
      )}
    </div>
  );
}
