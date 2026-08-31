import { GameState, MoveAction, PieceType, Color } from './types';
import { cloneBoard } from './utils';

/*
	It applies a legally certified move to an immutable copy of the board, handling both standard
	movement and complex mechanics (castling, promotion, en passant). It also updates game metadata,
	such as official clocks and castling rights.
*/

export function executeMove(gameState: GameState, move: MoveAction): GameState {
	const newBoard = cloneBoard(gameState.board);
	const piece = newBoard[move.from.row][move.from.col]!;
	const targetPiece = newBoard[move.to.row][move.to.col];

	const newGameState: GameState = {
		board: newBoard,
		turn: gameState.turn === Color.WHITE ? Color.BLACK : Color.WHITE,
		castling: { ...gameState.castling },
		enPassantTarget: null,
		halfMoveClock: gameState.halfMoveClock + 1,
		fullMoveClock: gameState.fullMoveClock + (gameState.turn === Color.BLACK ? 1 : 0)
	}

	if (piece.type === PieceType.PAWN || targetPiece !== null)
		newGameState.halfMoveClock = 0;
	const isEnPassant = piece.type === PieceType.PAWN
		&& Math.abs(move.to.col - move.from.col) === 1 && targetPiece === null;
	if (isEnPassant)
		newGameState.board[move.from.row][move.to.col] = null;
	const isCastling = piece.type === PieceType.KING && Math.abs(move.to.col - move.from.col) === 2;
	if (isCastling)
	{
		const isKingside = move.to.col > move.from.col;
		const rookFromCol = isKingside ? 7 : 0;
		const rookToCol = isKingside ? 5 : 3;

		newGameState.board[move.from.row][rookToCol] = newGameState.board[move.from.row][rookFromCol];
		newGameState.board[move.from.row][rookFromCol] = null;
	}
	if (piece.type === PieceType.PAWN && Math.abs(move.to.row - move.from.row) === 2)
	{
		const direction = piece.color === Color.WHITE ? -1 : 1;
		newGameState.enPassantTarget = { row: move.from.row + direction, col: move.from.col };
	}
	newGameState.board[move.to.row][move.to.col] = piece;
	newGameState.board[move.from.row][move.from.col] = null;

	if (piece.type === PieceType.PAWN && move.promotion)
			newGameState.board[move.to.row][move.to.col] = { type: move.promotion, color: piece.color };
	if (piece.type === PieceType.KING) {
		if (piece.color === Color.WHITE) {
			newGameState.castling.wK = false;
			newGameState.castling.wQ = false;
		} else {
			newGameState.castling.bK = false;
			newGameState.castling.bQ = false;
		}
	}

	if (piece.type === PieceType.ROOK) {
		if (move.from.row === 7 && move.from.col === 0) newGameState.castling.wQ = false;
		if (move.from.row === 7 && move.from.col === 7) newGameState.castling.wK = false;
		if (move.from.row === 0 && move.from.col === 0) newGameState.castling.bQ = false;
		if (move.from.row === 0 && move.from.col === 7) newGameState.castling.bK = false;
	}

	if (targetPiece?.type === PieceType.ROOK) {
		if (move.to.row === 7 && move.to.col === 0) newGameState.castling.wQ = false;
		if (move.to.row === 7 && move.to.col === 7) newGameState.castling.wK = false;
		if (move.to.row === 0 && move.to.col === 0) newGameState.castling.bQ = false;
		if (move.to.row === 0 && move.to.col === 7) newGameState.castling.bK = false;
	}
	return newGameState;
}