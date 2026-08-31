import { useState, useEffect, useRef } from 'react';
import { useSocket } from '../context/SocketContext';

interface GameState {
  gameId: string | number;
  whiteTimeMs: number;
  blackTimeMs: number;
  turnStartedAt: number | string;
  activeColor: string;
  moveCount?: number;
  moves?: unknown[];
}

// `running` freezes the local countdown (and the timeout claim) once the game is
// over — otherwise the interval keeps decrementing the last active player's clock.
export const useGameClock = (running: boolean = true) => {
	const [whiteTime, setWhiteTime] = useState<number>(0);
	const [blackTime, setBlackTime] = useState<number>(0);
	const [activeColor, setActiveColor] = useState<'w' | 'b' | null>(null);
  
	const gameStateRef = useRef<GameState | null>(null);
	const timeoutClaimedRef = useRef<boolean>(false);
	const { socket } = useSocket();

	useEffect(() => {
		if (!socket)
			return; 

		const handleSync = (data: GameState) => {
			const turnStartedAtMs = typeof data.turnStartedAt === 'string' 
				? new Date(data.turnStartedAt).getTime() 
				: data.turnStartedAt;

			const normalizedColor = data.activeColor?.toLowerCase().startsWith('w') ? 'w' : 'b';

			const moveCount = typeof data.moveCount === 'number'
				? data.moveCount
				: Array.isArray(data.moves) ? data.moves.length : undefined;

			gameStateRef.current = {
				...data,
				gameId: data.gameId ?? gameStateRef.current?.gameId,
				turnStartedAt: turnStartedAtMs,
				activeColor: normalizedColor,
				moveCount: moveCount ?? gameStateRef.current?.moveCount
			};

			if (typeof data.whiteTimeMs === 'number')
				setWhiteTime(data.whiteTimeMs);
			if (typeof data.blackTimeMs === 'number')
				setBlackTime(data.blackTimeMs);

			setActiveColor(normalizedColor);

			if (typeof data.whiteTimeMs === 'number' && typeof data.blackTimeMs === 'number' && data.whiteTimeMs > 0 && data.blackTimeMs > 0)
				timeoutClaimedRef.current = false;
		};

		socket.on('board_update', handleSync);
		socket.on('game_reconnected', handleSync);
		socket.on('game_start', handleSync);

		return () => {
			socket.off('board_update', handleSync);
			socket.off('game_reconnected', handleSync);
			socket.off('game_start', handleSync);
		};
	}, [socket]);

	useEffect(() => {
		if (!running)
			return;
		const interval = setInterval(() => {
		const state = gameStateRef.current;
		if (!state || !state.turnStartedAt)
			return;

		if (typeof state.moveCount === 'number' && state.moveCount < 2)
			return;

		const elapsed = Date.now() - (state.turnStartedAt as number);

		if (state.activeColor === 'w') {
			const remaining = Math.max(0, state.whiteTimeMs - elapsed);
			setWhiteTime(remaining);

			if (remaining === 0 && !timeoutClaimedRef.current)
			{
				timeoutClaimedRef.current = true;
				socket?.emit("claim_timeout", { gameId: state.gameId });
			}
		}
		else if (state.activeColor === 'b')
		{
			const remaining = Math.max(0, state.blackTimeMs - elapsed);
			setBlackTime(remaining);
			if (remaining === 0 && !timeoutClaimedRef.current)
			{
				timeoutClaimedRef.current = true;
				socket?.emit("claim_timeout", { gameId: state.gameId });
			}
		}
	}, 50);

	return () => clearInterval(interval);
}, [socket, running]);

	return { whiteTime, blackTime, activeColor };
};