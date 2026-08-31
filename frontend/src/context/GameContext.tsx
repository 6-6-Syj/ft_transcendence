import React, { createContext, useContext, useEffect, useState } from "react";
import { useSocket } from "./SocketContext";

export type ActiveGame = {
  gameId: number;
  whiteId: number;
};

interface GameContextType {
  activeGame: ActiveGame | null;
}

const GameContext = createContext<GameContextType | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const { socket } = useSocket();
  const [activeGame, setActiveGame] = useState<ActiveGame | null>(null);

  useEffect(() => {
    if (!socket) {
      setActiveGame(null);
      return;
    }

    const recoverActiveGame = () => socket.emit("game_recover");

    //  new active game
    const handleGameStart = (data: { gameId: number; whiteId: number }) => {
      setActiveGame({ gameId: data.gameId, whiteId: data.whiteId });
    };

    const handleGameReconnected = (data: {
      gameId: number;
      whiteId: number;
    }) => {
      setActiveGame({ gameId: data.gameId, whiteId: data.whiteId });
    };

    const handleGameOver = () => setActiveGame(null);

    const handleGameCancelled = () => setActiveGame(null);

    socket.on("connect", recoverActiveGame);
    socket.on("game_start", handleGameStart);
    socket.on("game_reconnected", handleGameReconnected);
    socket.on("game_over", handleGameOver);
    socket.on("game_cancelled", handleGameCancelled);

    if (socket.connected) recoverActiveGame();

    return () => {
      socket.off("connect", recoverActiveGame);
      socket.off("game_start", handleGameStart);
      socket.off("game_reconnected", handleGameReconnected);
      socket.off("game_over", handleGameOver);
      socket.off("game_cancelled", handleGameCancelled);
    };
  }, [socket]);

  return (
    <GameContext.Provider value={{ activeGame }}>
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const context = useContext(GameContext);
  if (!context) throw new Error("useGame must be used as GameProvider");
  return context;
}
