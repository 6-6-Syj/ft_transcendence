import { useEffect, useRef, useState } from "react";
import { useSocket } from "../context/SocketContext";
import { initChess, applyMove, createRing } from "./chessScene";
import { triggerCheckmate } from "./checkmateScene";
import type { ChessInit } from "./chessScene";
import type { WorkerRequest, WorkerResponse } from "../webworker/types";
import ChessWorker from "../webworker/chess.worker?worker";
import type { Mesh } from "@babylonjs/core";
import { Color3, StandardMaterial } from "@babylonjs/core";
import {
  useNotice,
  useChessBoardState,
  useDrawNegotiation,
  useConnectionStage,
} from "../hooks/chessGameHooks";
import {
  dlog,
  fenToBoard,
  computeBudgetMs,
  currentClock,
  CASTLE_ROOK,
  DIFFICULTY,
  HINT_MAX_DEPTH,
  HINT_STEP_BUDGET_MS,
  BOT_MIN_THINK_MS,
  type Difficulty,
} from "./chessLogic";

export type { Difficulty };

// Below this width the game runs in the flat 2D view
// at or above it, the 3D view
const IN_2D = () => window.innerWidth < 1400;

export type GameConfig =
  | { mode: "bot" }
  | { mode: "pvp"; gameId: number; playerIsWhite: boolean | null; myUserId: number }
  | { mode: "replay"; fens: string[]; moves: string[]; index: number };


export function useChessGame(config: GameConfig = { mode: "bot" }) {
  // Backend is the arbiter: moves are validated server-side over the socket,
  // and only applied on the board when `board_update` confirms them.
  const isPvp = config.mode === "pvp";
  const isReplay = config.mode === "replay";
  const replayFens = config.mode === "replay" ? config.fens : null;
  const replayMoves = config.mode === "replay" ? config.moves : null;
  const replayIndex = config.mode === "replay" ? config.index : 0;
  const replayFen =
    replayFens && replayFens.length ? (replayFens[replayIndex] ?? replayFens[0]) : null;
  const replayFenRef = useRef(replayFen);
  replayFenRef.current = replayFen;
  const prevReplayIndexRef = useRef(replayIndex);
  const { socket } = useSocket();
  const socketRef = useRef(socket);
  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);
  // Id of the TEMPORARY backend game (deleted when the game ends / we leave).
  const gameIdRef = useRef<number | null>(null);
  const gameOverRef = useRef(false);
  // A pawn promotion picked by the player is resolved before sending the move.
  const pendingPromoRef = useRef<{ from: string; to: string } | null>(null);
  // A reconnect payload that arrived before the scene finished loading (F5);
  const pendingReconnectRef = useRef<{
    gameId: number;
    fen: string;
    moves?: string[];
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const workerRef = useRef<InstanceType<typeof ChessWorker> | null>(null);
  const chessInitRef = useRef<ChessInit | null>(null);
  const { boardRef, plyRef, syncMetaFromFen, buildFen } = useChessBoardState();
  const hintRef = useRef<Mesh[]>([]);
  const checkTintRef = useRef<{ mat: StandardMaterial; emissive: Color3 }[] | null>(null);
  // Latest best move streamed by the background hint search (deepest so far).
  const currentHintRef = useRef<{ from: string; to: string } | null>(null);
  const hintShownRef = useRef(false);
  const hintAutoRef = useRef(false);
  const hintIdRef = useRef(0);
  const difficultyRef = useRef<Difficulty>("medium");
  const botMoveStartRef = useRef(0);
  const [botThinking, setBotThinking] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [hintPending, setHintPending] = useState(false);
  const [hintShown, setHintShown] = useState(false);
  const [cameraMoved, setCameraMoved] = useState(false);
  const [promotionPending, setPromotionPending] = useState<{
    sq: string;
    isWhite: boolean;
  } | null>(null);
  const [gameOver, setGameOver] = useState<string | null>(null);
  const [checkmatePending, setCheckmatePending] = useState<{
    loserIsWhite: boolean;
    result: string;
  } | null>(null);
  const [gameEnding, setGameEnding] = useState(false);
  const [playerIsWhite, setPlayerIsWhite] = useState<boolean | null>(
    config.mode === "pvp" ? config.playerIsWhite : null,
  );
  const [difficulty, setDifficultyState] = useState<Difficulty | null>(null);
  const { notice, flashNotice } = useNotice();
  const [opponentName, setOpponentName] = useState<string | null>(null);
  const [gameUnavailable, setGameUnavailable] = useState(false);

  const {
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
  } = useConnectionStage({ isPvp, gameOver, playerIsWhite });

  const { incomingDrawOffer, drawOfferSent, offerDraw, respondDraw, resetDraw } =
    useDrawNegotiation({ socket, isPvp, gameIdRef, gameOverRef, flashNotice });

  const chooseDifficulty = (d: Difficulty) => {
    difficultyRef.current = d;
    setDifficultyState(d);
  };

  const clearHintHighlight = () => {
    for (const ring of hintRef.current) ring.dispose();
    hintRef.current = [];
  };

  const highlightHint = (from: string, to: string) => {
    if (!chessInitRef.current) return;
    clearHintHighlight();
    const { scene } = chessInitRef.current;
    hintRef.current.push(
      createRing(`hint_ring_${from}`, from, [0.3, 0.5, 0.9], scene, 0.9),
    );
    hintRef.current.push(
      createRing(`hint_ring_${to}`, to, [0.3, 0.8, 0.4], scene),
    );
  };

  const clearCheckHighlight = () => {
    chessInitRef.current?.setCheckedSquare(null);
    if (checkTintRef.current) {
      for (const { mat, emissive } of checkTintRef.current)
        mat.emissiveColor = emissive;
      checkTintRef.current = null;
    }
  };

  // Mark the king of the given colour (the side left in check / mated) as in danger:
  // swap its sprite to the "in check" image in 2D, tint the 3D piece red in 3D.
  const showCheckedKing = (isWhite: boolean) => {
    const ci = chessInitRef.current;
    if (!ci) return;
    clearCheckHighlight();
    const kingCode = isWhite ? "K" : "k";
    const kingSq = Object.keys(boardRef.current).find(
      (sq) => boardRef.current[sq] === kingCode,
    );
    if (!kingSq) return;
    if (IN_2D()) {
      ci.setCheckedSquare(kingSq);
      return;
    }
    const king = ci.pieceMap.get(kingSq);
    if (!king) return;
    const RED = new Color3(0.6, 0, 0);
    const saved: { mat: StandardMaterial; emissive: Color3 }[] = [];
    const seen = new Set<StandardMaterial>();
    for (const m of [king, ...king.getChildMeshes(false)]) {
      const mat = m.material;
      if (mat instanceof StandardMaterial && !seen.has(mat)) {
        seen.add(mat);
        saved.push({ mat, emissive: mat.emissiveColor.clone() });
        mat.emissiveColor = RED;
      }
    }
    checkTintRef.current = saved;
  };

  const toggleHint = () => {
    const next = !hintAutoRef.current;
    hintAutoRef.current = next;
    setHintShown(next);
    hintShownRef.current = next;
    if (next) {
      if (currentHintRef.current) {
        setHintPending(false);
        highlightHint(currentHintRef.current.from, currentHintRef.current.to);
      } else {
        setHintPending(true);
      }
    } else {
      clearHintHighlight();
      setHintPending(false);
    }
  };

  const sendHintRequest = () => {
    if (!workerRef.current || playerIsWhite === null) return;
    currentHintRef.current = null;
    hintShownRef.current = hintAutoRef.current;
    const id = ++hintIdRef.current;
    const playerColor = playerIsWhite ? "w" : "b";
    const fen = buildFen(playerColor);
    dlog(`→ hint request (${playerColor} to move)`);
    workerRef.current.postMessage({
      type: "hint",
      fen,
      maxDepth: HINT_MAX_DEPTH,
      stepBudgetMs: HINT_STEP_BUDGET_MS,
      id,
    } satisfies WorkerRequest);
  };

  const resetHintState = () => {
    clearHintHighlight();
    currentHintRef.current = null;
    hintShownRef.current = false;
    hintIdRef.current++;
    setHintPending(false);
  };

  const requestBotMove = (botColor: string) => {
    const fen = buildFen(botColor);
    const preset = DIFFICULTY[difficultyRef.current];
    const budgetMs = computeBudgetMs(currentClock(), preset.maxBudgetMs);
    botMoveStartRef.current = Date.now();
    setBotThinking(true);
    chessInitRef.current?.setEnabled(false);
    dlog(
      `→ move request depth≤${preset.maxDepth} budget=${budgetMs === 0 ? "default(10s)" : budgetMs + "ms"} temp=${preset.temperature} (${botColor} to move)`,
    );
    workerRef.current?.postMessage({
      type: "move",
      fen,
      budgetMs,
      maxDepth: preset.maxDepth,
      temperature: preset.temperature,
      seed: Math.floor(Math.random() * 2 ** 32),
    } satisfies WorkerRequest);
  };

  const finishCheckmate = (result: string) => {
    chessInitRef.current?.setEnabled(false);
    setGameEnding(true);
    setTimeout(() => {
      if (chessInitRef.current && !chessInitRef.current.scene.isDisposed)
        setGameOver(result);
    }, 700);
  };

  const revealCheckmateButton = (loserIsWhite: boolean, result: string) => {
    chessInitRef.current?.setEnabled(false);
    setGameEnding(true);
    setTimeout(() => {
      if (chessInitRef.current && !chessInitRef.current.scene.isDisposed)
        setCheckmatePending({ loserIsWhite, result });
    }, 600);
  };

  const playCheckmate = () => {
    if (!checkmatePending || !chessInitRef.current) return;
    const { loserIsWhite, result } = checkmatePending;
    setCheckmatePending(null);
    triggerCheckmate(
      loserIsWhite,
      chessInitRef.current.pieceMap,
      chessInitRef.current.scene,
    ).then(() => setGameOver(result));
  };

  // from->to; `reverse` plays it back (to->from). `applyMove` only animates the main mover
  const animateUciStep = (
    uci: string,
    targetBoard: Record<string, string>,
    reverse: boolean,
  ): Promise<void> => {
    const ci = chessInitRef.current;
    if (!ci || ci.scene.isDisposed) {
      boardRef.current = targetBoard;
      return Promise.resolve();
    }
    const src = reverse ? uci.slice(2, 4) : uci.slice(0, 2);
    const dst = reverse ? uci.slice(0, 2) : uci.slice(2, 4);
    applyMove(src, dst, ci.pieceMap, ci.scene);
    const castle = CASTLE_ROOK[uci.slice(0, 4)];
    if (castle) {
      const rSrc = reverse ? castle.to : castle.from;
      const rDst = reverse ? castle.from : castle.to;
      applyMove(rSrc, rDst, ci.pieceMap, ci.scene);
    }
    return new Promise((resolve) => {
      window.setTimeout(() => {
        if (!ci.scene.isDisposed) void ci.reconcileFromBoard(targetBoard);
        boardRef.current = targetBoard;
        resolve();
      }, 100);
    });
  };

  // Replay: react to the shown ply. A single step forward/back is animated.
  useEffect(() => {
    if (!isReplay || !replayFens || replayFens.length === 0) return;
    const prev = prevReplayIndexRef.current;
    prevReplayIndexRef.current = replayIndex;
    const target = fenToBoard(replayFens[replayIndex] ?? replayFens[0]);
    const ci = chessInitRef.current;
    if (!ci || ci.scene.isDisposed) {
      boardRef.current = target;
      return;
    }
    clearHintHighlight();
    clearCheckHighlight();
    const delta = replayIndex - prev;
    if (delta === 1 && replayMoves?.[prev]) {
      void animateUciStep(replayMoves[prev], target, false);
    } else if (delta === -1 && replayMoves?.[replayIndex]) {
      void animateUciStep(replayMoves[replayIndex], target, true);
    } else {
      void ci.reconcileFromBoard(target);
      boardRef.current = target;
    }
  }, [isReplay, replayIndex, replayFens]);

  useEffect(() => {
    if (config.mode !== "pvp" || playerIsWhite !== null || !socket) return;
    const myId = config.myUserId;
    const gid = config.gameId;
    const onReconnect = (r: {
      gameId: number;
      fen: string;
      moves?: string[];
      whiteId: number;
      whiteName?: string;
      blackName?: string;
    }) => {
      // Ignore a reconnect that is not for the game in our URL.
      if (r.gameId !== gid) return;
      // Buffer the position so the main effect applies it once the scene is ready.
      pendingReconnectRef.current = {
        gameId: r.gameId,
        fen: r.fen,
        moves: r.moves,
      };
      const iAmWhite = r.whiteId === myId;
      setPlayerIsWhite(iAmWhite);
      if (r.whiteName && r.blackName)
        setOpponentName(iAmWhite ? r.blackName : r.whiteName);
    };
    const onUnavailable = (r: { gameId: number }) => {
      if (r.gameId === gid) setGameUnavailable(true);
    };
    const onClosedGameOver = (r: { whiteId?: number }) => {
      setPlayerIsWhite(r.whiteId != null ? r.whiteId === myId : true);
    };
    const onClosedGameCancelled = () => setGameUnavailable(true);
    socket.on("game_reconnected", onReconnect);
    socket.on("game_unavailable", onUnavailable);
    socket.on("game_over", onClosedGameOver);
    socket.on("game_cancelled", onClosedGameCancelled);
    socket.emit("game.sync", { gameId: gid });
    return () => {
      socket.off("game_reconnected", onReconnect);
      socket.off("game_unavailable", onUnavailable);
      socket.off("game_over", onClosedGameOver);
      socket.off("game_cancelled", onClosedGameCancelled);
    };
  }, [isPvp, playerIsWhite, socket]);

  useEffect(() => {
    if (playerIsWhite === null && !isReplay) return;
    // On a reload (F5) the socket is created after this component mounts.
    if (!socket) return;
    socketRef.current = socket;
    const isWhite = playerIsWhite ?? true;
    const botColor = isWhite ? "b" : "w";
    const myUserId = config.mode === "pvp" ? config.myUserId : -1;
    const myGameId = config.mode === "pvp" ? config.gameId : null;
    gameOverRef.current = false;
    plyRef.current = 0;
    setCanUndo(false);
    workerRef.current = isPvp ? null : new ChessWorker();

    if (workerRef.current)
      workerRef.current.onmessage = (e: MessageEvent<WorkerResponse>) => {
        const msg = e.data;

      if (msg.type === "hint") {
        if (msg.id !== hintIdRef.current) return; // stale result from a superseded hint
        if (!msg.move || msg.move.length < 4) return;
        currentHintRef.current = {
          from: msg.move.slice(0, 2),
          to: msg.move.slice(2, 4),
        };
        if (hintShownRef.current) {
          setHintPending(false);
          highlightHint(currentHintRef.current.from, currentHintRef.current.to);
        }
        return;
      }

      // msg.type === "move": the bot's move is ready. Send it to the backend for
      // validation + persistence; it is applied when board_update comes back.
      const move = msg.move;
      resetHintState();
      if (!move || move.length < 4) {
        setBotThinking(false);
        return;
      }
      if (msg.sampled) dlog(`bot played a sampled move: ${move}`);
      const uci = move.slice(0, 4) + (move[4] ? move[4].toLowerCase() : "");
      // Keep a minimum "thinking" time so the bot never plays instantly.
      const wait = Math.max(0, BOT_MIN_THINK_MS - (Date.now() - botMoveStartRef.current));
      window.setTimeout(() => {
        setBotThinking(false);
        if (gameOverRef.current || gameIdRef.current === null || !socketRef.current)
          return;
        socketRef.current.emit("move.play", { gameId: gameIdRef.current, uci });
      }, wait);
    };

    const endBotGame = () => {
      if (!isPvp && gameIdRef.current !== null) {
        socketRef.current?.emit("game.end", { gameId: gameIdRef.current });
        gameIdRef.current = null;
      }
    };

    // --- Decide what happens once a move has been applied ---
    const handleAfterMove = (fen: string, status: string) => {
      clearCheckHighlight();
      if (status === "mate") {
        gameOverRef.current = true;
        setCanUndo(false);
        endBotGame();
        const loserIsWhite = fen.split(" ")[1] === "w";
        const result = loserIsWhite ? "Black wins!" : "White wins!";
        showCheckedKing(loserIsWhite);
        if (IN_2D())
          finishCheckmate(result); // 2D: message, no animation
        else revealCheckmateButton(loserIsWhite, result); // 3D: banner + animation
        return;
      }
      if (status === "stalemate" || status === "draw") {
        gameOverRef.current = true;
        setCanUndo(false);
        endBotGame();
        setGameOver("Draw!");
        return;
      }
      if (status === "check") {
        // The side to move (per the FEN) is the one left in check.
        showCheckedKing(fen.split(" ")[1] === "w");
      }
      if (isPvp) {
        // opponent's move will arrive as another broadcast board_update.
        chessInitRef.current?.setEnabled(
          fen.split(" ")[1] === (isWhite ? "w" : "b"),
        );
        return;
      }
      if (fen.split(" ")[1] === botColor) {
        setCanUndo(false); // we just played -> bot answers, nothing to take back yet
        requestBotMove(botColor);
      } else {
        chessInitRef.current?.setEnabled(true); // bot just played -> your turn
        setCanUndo(plyRef.current >= 2); // at least one (player, bot) pair to rewind
        sendHintRequest();
      }
    };

    // --- Apply a move the backend has just confirmed (source of truth) ---
    const applyConfirmedMove = (uci: string, fen: string, status: string) => {
      const ci = chessInitRef.current;
      if (!ci) return;
      resetHintState();
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promoLetter = uci.length > 4 ? uci[4] : undefined;
      const piece = boardRef.current[from];
      if (!piece) return;
      const promo = promoLetter
        ? piece === piece.toUpperCase()
          ? promoLetter.toUpperCase()
          : promoLetter.toLowerCase()
        : undefined;

      const isEnPassant =
        piece.toUpperCase() === "P" &&
        from[0] !== to[0] &&
        !boardRef.current[to];
      if (isEnPassant) {
        const capturedSq = `${to[0]}${from[1]}`;
        delete boardRef.current[capturedSq];
        ci.pieceMap.get(capturedSq)?.dispose();
        ci.pieceMap.delete(capturedSq);
      }

      boardRef.current[to] = promo ?? piece;
      delete boardRef.current[from];
      plyRef.current += 1;
      applyMove(from, to, ci.pieceMap, ci.scene);

      const castle = CASTLE_ROOK[`${from}${to}`];
      if (castle) {
        boardRef.current[castle.to] = boardRef.current[castle.from];
        delete boardRef.current[castle.from];
        applyMove(castle.from, castle.to, ci.pieceMap, ci.scene);
      }

      // Re-sync clocks / castling / en passant from the authoritative FEN.
      syncMetaFromFen(fen);

      void (async () => {
        if (promo) await ci.promotePawn(to, promo);
        if (ci.scene.isDisposed) return;
        ci.syncSprites();
        handleAfterMove(fen, status);
      })();
    };

    // Bot takeback confirmed by the backend: rewind the board to the previous
    // position (the backend already popped the (player, bot) ply pair).
    const applyRewind = (
      fen: string,
      status: string,
      undone?: { uci: string; toFen: string }[],
    ) => {
      const ci = chessInitRef.current;
      if (!ci) return;
      resetHintState();
      clearCheckHighlight();
      const parts = fen.split(" ");
      syncMetaFromFen(fen);
      gameOverRef.current = false;
      plyRef.current = Math.max(0, plyRef.current - 2);

      const finish = () => {
        if (ci.scene.isDisposed) return;
        boardRef.current = fenToBoard(fen);
        // After popping a (player, bot) pair it is always the player's turn.
        if (status === "check") showCheckedKing(parts[1] === "w");
        ci.setEnabled(true);
        setCanUndo(plyRef.current >= 2);
        sendHintRequest();
      };

      // No animation data (older backend)=, snap straight to the position.
      if (!undone || undone.length === 0) {
        boardRef.current = fenToBoard(fen);
        void (async () => {
          await ci.rebuildFromBoard(boardRef.current);
          finish();
        })();
        return;
      }

      ci.setEnabled(false);
      void (async () => {
        for (const step of undone) {
          if (ci.scene.isDisposed) return;
          await animateUciStep(step.uci, fenToBoard(step.toFen), true);
        }
        finish();
      })();
    };

    // Player clicked a destination: only send the attempt; the piece is not moved
    // until board_update confirms it is legal.
    const onChessMove = (e: Event) => {
      if (gameOverRef.current) return;
      const { from, to } = (e as CustomEvent<{ from: string; to: string }>)
        .detail;
      const piece = boardRef.current[from];
      if (!piece || gameIdRef.current === null || !socketRef.current) return;

      const fileDelta = Math.abs(from.charCodeAt(0) - to.charCodeAt(0));
      const isPromotion =
        fileDelta <= 1 &&
        ((piece === "P" && from[1] === "7" && to[1] === "8") ||
          (piece === "p" && from[1] === "2" && to[1] === "1"));
      if (isPromotion) {
        pendingPromoRef.current = { from, to };
        chessInitRef.current?.setEnabled(false);
        setPromotionPending({ sq: to, isWhite: piece === "P" });
        return;
      }

      chessInitRef.current?.setEnabled(false); // lock input until confirmed
      setCanUndo(false); // hide takeback while the move is in flight / bot replies
      socketRef.current.emit("move.play", {
        gameId: gameIdRef.current,
        uci: `${from}${to}`,
      });
    };
    window.addEventListener("chess-move", onChessMove as EventListener);

    // --- Backend events (arbiter) ---
    const onBoardUpdate = (r: { fen: string; uci: string; status: string }) => {
      applyConfirmedMove(r.uci, r.fen, r.status);
    };
    const onBoardRewind = (r: {
      fen: string;
      status: string;
      undone?: { uci: string; toFen: string }[];
    }) => {
      applyRewind(r.fen, r.status, r.undone);
    };
    const onMoveRejected = (r: { reason: string }) => {
      dlog(`move rejected: ${r.reason}`);
      setBotThinking(false);
      if (!gameOverRef.current) {
        chessInitRef.current?.setEnabled(true);
        setCanUndo(plyRef.current >= 2); // move/undo bounced -> restore takeback
      }
    };
    const onGameCreated = (r: { gameId: number }) => {
      gameIdRef.current = r.gameId;
      if (isWhite) sendHintRequest();
      else requestBotMove("w");
    };
    // Online-only: the backend ends the game (resign, timeout, forfeit…).
    const onGameOver = (r: { reason?: string; winnerId?: number | null }) => {
      if (gameOverRef.current) return;
      gameOverRef.current = true;
      chessInitRef.current?.setEnabled(false);
      resetDraw();
      const iWon = r?.winnerId != null && r.winnerId === myUserId;
      let msg: string;
      if (r?.reason === "draw") msg = "Draw!";
      else if (r?.reason === "opponent_disconnected_timeout")
        msg = iWon ? "Opponent left — you win!" : "You disconnected — you lose!";
      else if (r?.reason === "resign")
        msg = iWon ? "Opponent resigned — you win!" : "You resigned";
      else if (r?.reason === "timeout")
        msg = iWon ? "You win on time!" : "You lost on time";
      // Refreshed onto a game that had already ended: the row keeps the outcome
      // but not how it was reached, so this is as precise as we can be.
      else if (r?.reason === "game_finished")
        msg = iWon ? "You win!" : "You lost";
      else msg = "Game over";
      setGameOver(msg);
    };
    // F5 / reload: the backend re-sends the live game state so we can rebuild the
    // board to the current position instead of restarting from scratch.
    type ReconnectData = {
      gameId: number;
      fen: string;
      moves?: string[];
      whiteName?: string;
      blackName?: string;
      inConnectionStage?: boolean;
      readyMsLeft?: number | null;
    };
    const applyReconnect = (r: ReconnectData) => {
      if (myGameId !== null && r.gameId !== myGameId) return;
      const ci = chessInitRef.current;
      if (!ci || ci.scene.isDisposed) return;
      gameIdRef.current = r.gameId;
      gameOverRef.current = false;
      const parts = r.fen.split(" ");
      const myTurn = parts[1] === (isWhite ? "w" : "b");
      if (!r.moves || r.moves.length === 0) {
        ci.setEnabled(myTurn);
        return;
      }
      boardRef.current = fenToBoard(r.fen);
      syncMetaFromFen(r.fen);
      void ci.rebuildFromBoard(boardRef.current).then(() => {
        if (!ci.scene.isDisposed) ci.setEnabled(myTurn);
      });
    };
    const onGameReconnected = (r: ReconnectData) => {
      // Backend auto-reconnects to the current game on socket connect.
      if (myGameId !== null && r.gameId !== myGameId) return;
      if (r.whiteName && r.blackName)
        setOpponentName(isWhite ? r.blackName : r.whiteName);
      // On an F5 mid-game the stage is already closed server-side and game_ready
      // will never come again: unblock the overlay from the payload itself.
      if (r.inConnectionStage === false) setOpponentReady(true);
      // The stage deadline runs from game_start, so only the server knows how
      // much of it is actually left by the time our scene is up.
      else if (r.readyMsLeft != null) setStageDeadline(Date.now() + r.readyMsLeft);
      if (!chessInitRef.current || chessInitRef.current.scene.isDisposed) {
        pendingReconnectRef.current = r;
        return;
      }
      applyReconnect(r);
    };
    const onGameReady = () => {
      setOpponentReady(true);
      setStageDeadline(null);
    };
    const onOpponentDisconnected = (data: {
      timeout?: number;
      outcome?: "cancel" | "forfeit";
    }) => {
      setOpponentGone(true);
      setDisconnectOutcome(data?.outcome ?? "forfeit");
      // The server arms its timer as it emits, so counting from now is as
      // accurate as the round-trip.
      setStageDeadline(Date.now() + (data?.timeout ?? 30) * 1000);
    };
    const onOpponentReconnected = () => {
      setOpponentGone(false);
      setDisconnectOutcome(null);
      setStageDeadline(null);
    };
    const onGameCancelled = (data: { reason: string }) => {
      setGameCancelled(data.reason);
      setStageDeadline(null);
    };
    socketRef.current?.on("board_update", onBoardUpdate);
    socketRef.current?.on("move_rejected", onMoveRejected);
    if (isPvp) {
      socketRef.current?.on("game_over", onGameOver);
      socketRef.current?.on("game_reconnected", onGameReconnected);
      socketRef.current?.on("game_ready", onGameReady);
      socketRef.current?.on("game_cancelled", onGameCancelled);
      socketRef.current?.on("opponent_disconnected", onOpponentDisconnected);
      socketRef.current?.on("opponent_reconnected", onOpponentReconnected);
      if (config.mode === "pvp")
        socketRef.current?.emit("game.sync", { gameId: config.gameId });
    } else {
      socketRef.current?.on("game_created", onGameCreated);
      socketRef.current?.on("board_rewind", onBoardRewind);
    }

    if (!canvasRef.current) return;
    let cancelled = false;
    let dragging = false;
    const canvas = canvasRef.current;
    const onDown = () => {
      dragging = true;
    };
    // The 2D view (< 1400px) locks the camera, so never offer "Recenter" there.
    const cameraIsFree = () => window.innerWidth >= 1400;
    const onMove = () => {
      if (dragging && cameraIsFree()) setCameraMoved(true);
    };
    const onUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      // The wheel zooms the 3D camera, so keep it from scrolling/zooming the page.
      if (cameraIsFree()) {
        e.preventDefault();
        setCameraMoved(true);
      }
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    const startId = requestAnimationFrame(async () => {
      const init = await initChess(canvas, isWhite);
      if (cancelled) {
        init.cleanup();
        return;
      }
      chessInitRef.current = init;
      setSceneReady(true);
      if (isReplay)
      {
        init.setEnabled(false);
        // Settle on the latest known position.
        const fen = replayFenRef.current;
        if (fen) {
          prevReplayIndexRef.current = replayIndex;
          boardRef.current = fenToBoard(fen);
          void init.reconcileFromBoard(boardRef.current);
        }
      }
      else if (config.mode === "pvp") {
        // Game already exists: join it by id. White has the first move.
        gameIdRef.current = config.gameId;
        init.setEnabled(isWhite);
        // Scene loaded: this is the "ready" signal of the connection stage. Sent
        // before game.sync so the sync answer reports a coherent stage state.
        socketRef.current?.emit("game.ready", { gameId: config.gameId });
        if (pendingReconnectRef.current) {
          // A reconnect payload arrived while the scene was still loading (F5 /
          // fast sync). game.sync was already emitted above.
          applyReconnect(pendingReconnectRef.current);
          pendingReconnectRef.current = null;
        }
      } else {
        // Create the temporary backend game; onGameCreated then starts play.
        socketRef.current?.emit("game.create");
      }
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(startId);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("wheel", onWheel);
      clearHintHighlight();
      clearCheckHighlight();
      chessInitRef.current?.cleanup();
      chessInitRef.current = null;
      window.removeEventListener("chess-move", onChessMove as EventListener);
      socketRef.current?.off("board_update", onBoardUpdate);
      socketRef.current?.off("board_rewind", onBoardRewind);
      socketRef.current?.off("move_rejected", onMoveRejected);
      socketRef.current?.off("game_created", onGameCreated);
      socketRef.current?.off("game_over", onGameOver);
      socketRef.current?.off("game_reconnected", onGameReconnected);
      socketRef.current?.off("game_ready", onGameReady);
      socketRef.current?.off("game_cancelled", onGameCancelled);
      socketRef.current?.off("opponent_disconnected", onOpponentDisconnected);
      socketRef.current?.off("opponent_reconnected", onOpponentReconnected);
      // Delete the temporary BOT game if it is still running when we leave.
      if (!isPvp && gameIdRef.current !== null && !gameOverRef.current) {
        socketRef.current?.emit("game.end", { gameId: gameIdRef.current });
        gameIdRef.current = null;
      }
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, [playerIsWhite, socket]);

  const onPromotionChoose = (pieceCode: string) => {
    const pend = pendingPromoRef.current;
    if (!pend || gameIdRef.current === null || !socketRef.current) return;
    setPromotionPending(null);
    pendingPromoRef.current = null;
    resetHintState();
    // Send the promotion move; it is applied on board_update like any other.
    socketRef.current.emit("move.play", {
      gameId: gameIdRef.current,
      uci: `${pend.from}${pend.to}${pieceCode.toLowerCase()}`,
    });
  };

  const resetCamera = () => {
    chessInitRef.current?.resetCamera();
    setCameraMoved(false);
  };

  // --- PvP actions (no-ops outside a live online game) ---
  const resign = () => {
    if (!isPvp || gameOverRef.current || gameIdRef.current === null) return;
    socketRef.current?.emit("resign_game", { gameId: gameIdRef.current });
  };

  // Bot only: ask the backend to take back our last move (and the bot's reply).
  // The board is rebuilt when board_rewind comes back (the backend stays the arbiter).
  const undoMove = () => {
    if (isPvp) return;
    if (gameIdRef.current === null || !socketRef.current) return;
    if (gameOverRef.current || plyRef.current < 2) return;
    setCanUndo(false);
    chessInitRef.current?.setEnabled(false);
    resetHintState();
    socketRef.current.emit("move.undo", { gameId: gameIdRef.current });
  };

  return {
    canvasRef,
    connectionStage,
    stageSecsLeft,
    stageOutcome,
    gameCancelled,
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
    isPvp,
    resign,
    offerDraw,
    respondDraw,
    incomingDrawOffer,
    drawOfferSent,
    notice,
    opponentName,
    gameUnavailable,
  };
}
