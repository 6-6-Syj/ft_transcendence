import { useEffect, useRef, useState, type MutableRefObject } from "react";
import type { Socket } from "socket.io-client";
import {
  boardToFen,
  INIT_BOARD,
  DRAW_OFFER_MS,
} from "../babylon/chessLogic";

function useStageCountdown(deadline: number | null): number | null {
  const [secsLeft, setSecsLeft] = useState<number | null>(null);
  useEffect(() => {
    if (deadline === null) {
      setSecsLeft(null);
      return;
    }
    const tick = () =>
      setSecsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [deadline]);
  return secsLeft;
}

export function useNotice(durationMs = 3000) {
  const [notice, setNotice] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const flashNotice = (msg: string) => {
    setNotice(msg);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setNotice(null), durationMs);
  };
  return { notice, flashNotice };
}

export function useChessBoardState() {
  const boardRef = useRef<Record<string, string>>({ ...INIT_BOARD });
  const halfmoveRef = useRef(0);
  const fullmoveRef = useRef(1);
  const castlingRef = useRef("KQkq");
  const enPassantRef = useRef("-");
  // Number of plies applied so far; a takeback removes 2 (player move + bot reply).
  const plyRef = useRef(0);

  const syncMetaFromFen = (fen: string) => {
    const parts = fen.split(" ");
    if (parts.length < 6) return;
    castlingRef.current = parts[2];
    enPassantRef.current = parts[3];
    halfmoveRef.current = parseInt(parts[4], 10) || 0;
    fullmoveRef.current = parseInt(parts[5], 10) || 1;
  };

  const buildFen = (turn: string) =>
    boardToFen(
      boardRef.current,
      turn,
      castlingRef.current,
      enPassantRef.current,
      halfmoveRef.current,
      fullmoveRef.current,
    );

  return {
    boardRef,
    halfmoveRef,
    fullmoveRef,
    castlingRef,
    enPassantRef,
    plyRef,
    syncMetaFromFen,
    buildFen,
  };
}

export type ConnectionStage =
  | "loading"
  | "waiting_opponent"
  | "opponent_gone"
  | null;

export function useConnectionStage(params: {
  isPvp: boolean;
  gameOver: string | null;
  playerIsWhite: boolean | null;
}) {
  const { isPvp, gameOver, playerIsWhite } = params;
  const [sceneReady, setSceneReady] = useState(false);
  const [opponentReady, setOpponentReady] = useState(false);
  const [opponentGone, setOpponentGone] = useState(false);
  const [gameCancelled, setGameCancelled] = useState<string | null>(null);
  // Absolute epoch ms, not a tick counter: a countdown that survives a stalled
  // tab or a slow frame without drifting away from the server's own timer.
  const [stageDeadline, setStageDeadline] = useState<number | null>(null);
  // What the opponent's grace period ends in: a forfeit only once both players
  // have moved, a plain cancel before that. The server decides, we just report.
  const [disconnectOutcome, setDisconnectOutcome] = useState<
    "cancel" | "forfeit" | null
  >(null);
  const stageSecsLeft = useStageCountdown(stageDeadline);

  /*
    Connection stage shown to the player. Loading covers both modes (the GLB
    assets weigh ~24MB); the opponent states are PvP-only. A finished game never
    shows it: GameOverBanner takes over.
  */
  const connectionStage: ConnectionStage =
    // In bot mode nothing loads until the difficulty and side banners are done.
    gameOver !== null || playerIsWhite === null
      ? null
      : !sceneReady
        ? "loading"
        : !isPvp
          ? null
          : !opponentReady
            ? "waiting_opponent"
            : opponentGone
              ? "opponent_gone"
              : null;

  // Waiting on a load can only ever end in a cancel; a drop mid-game depends on
  // whether both players had moved.
  const stageOutcome: "cancel" | "forfeit" | null =
    connectionStage === "waiting_opponent"
      ? "cancel"
      : connectionStage === "opponent_gone"
        ? disconnectOutcome
        : null;

  return {
    setSceneReady,
    setOpponentReady,
    setOpponentGone,
    setGameCancelled,
    setStageDeadline,
    setDisconnectOutcome,
    gameCancelled,
    connectionStage,
    stageOutcome,
    stageSecsLeft,
  };
}

export function useDrawNegotiation(params: {
  socket: Socket | null;
  isPvp: boolean;
  gameIdRef: MutableRefObject<number | null>;
  gameOverRef: MutableRefObject<boolean>;
  flashNotice: (msg: string) => void;
}) {
  const { socket, isPvp, gameIdRef, gameOverRef, flashNotice } = params;
  const [incomingDrawOffer, setIncomingDrawOffer] = useState(false);
  const [drawOfferSent, setDrawOfferSent] = useState(false);
  const drawInTimerRef = useRef<number | null>(null);
  const drawOutTimerRef = useRef<number | null>(null);

  const clearDrawInTimer = () => {
    if (drawInTimerRef.current) window.clearTimeout(drawInTimerRef.current);
    drawInTimerRef.current = null;
  };
  const clearDrawOutTimer = () => {
    if (drawOutTimerRef.current) window.clearTimeout(drawOutTimerRef.current);
    drawOutTimerRef.current = null;
  };

  const resetDraw = () => {
    clearDrawInTimer();
    clearDrawOutTimer();
    setIncomingDrawOffer(false);
    setDrawOfferSent(false);
  };

  useEffect(() => {
    if (!socket || !isPvp) return;
    const onDrawOffered = () => {
      if (gameOverRef.current) return;
      setIncomingDrawOffer(true);
      clearDrawInTimer();
      drawInTimerRef.current = window.setTimeout(() => {
        setIncomingDrawOffer(false);
      }, DRAW_OFFER_MS);
    };
    const onDrawDeclined = () => {
      clearDrawOutTimer();
      setDrawOfferSent(false);
      flashNotice("Draw declined");
    };
    socket.on("draw_offered", onDrawOffered);
    socket.on("draw_declined", onDrawDeclined);
    return () => {
      socket.off("draw_offered", onDrawOffered);
      socket.off("draw_declined", onDrawDeclined);
      clearDrawInTimer();
      clearDrawOutTimer();
    };
  }, [socket, isPvp]);

  const offerDraw = () => {
    if (!isPvp || gameOverRef.current || gameIdRef.current === null) return;
    socket?.emit("offer_draw", { gameId: gameIdRef.current });
    setDrawOfferSent(true);
    // Our own offer auto-expires so the "Draw offered…" state reverts after 10s.
    clearDrawOutTimer();
    drawOutTimerRef.current = window.setTimeout(() => {
      setDrawOfferSent(false);
    }, DRAW_OFFER_MS);
  };
  const respondDraw = (accept: boolean) => {
    if (gameIdRef.current === null) return;
    clearDrawInTimer();
    setIncomingDrawOffer(false);
    socket?.emit(accept ? "accept_draw" : "decline_draw", {
      gameId: gameIdRef.current,
    });
  };

  return { incomingDrawOffer, drawOfferSent, offerDraw, respondDraw, resetDraw };
}
