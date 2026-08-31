import { GameState, MoveAction, MoveResponse, Color, PieceType, Position, Board } from './types';
import { moveToUCI, gameSateToFen } from './utils';
import { isValidMove, isSquareAttacked } from './validation';
import { executeMove } from './execute';


function isCurrentKingInCheck(gameState: GameState): boolean {
	let kingPos: Position | null = null;
	for (let r = 0; r < 8; r++) {
		for (let c = 0; c < 8; c++) {
			const p = gameState.board[r][c];
			if (p && p.type === PieceType.KING && p.color === gameState.turn) {
				kingPos = { row: r, col: c };
				break;
			}
		}
		if (kingPos) break;
	}
	
	if (!kingPos) return false;
	
	const enemyColor = gameState.turn === Color.WHITE ? Color.BLACK : Color.WHITE;
	return isSquareAttacked(gameState.board, kingPos, enemyColor);
}

/*
	This function checks whether neither player has the pieces necessary to deliver checkmate, if so, the game ends. The standard cases are:
		- King vs. King
		- King + Bishop vs. King
		- King + Knight vs. King
		- King + Bishop vs. King + Bishop, both bishops on the same square color
*/

function hasInsufficientMaterial(board: Board): boolean {
	let minorCount = 0;
	let knightCount = 0;
	const bishopSquareColors = new Set<number>();

	for (let r = 0; r < 8; r++)
	{
		for (let c = 0; c < 8; c++) {
			const piece = board[r][c];
			if (!piece || piece.type === PieceType.KING)
				continue;
			if (piece.type === PieceType.PAWN || piece.type === PieceType.ROOK || piece.type === PieceType.QUEEN)
				return false;
			minorCount++;
			if (piece.type === PieceType.KNIGHT)
				knightCount++;
			else
				bishopSquareColors.add((r + c) % 2);
		}
	}

	if (minorCount <= 1)
		return true;
	if (knightCount === 0 && bishopSquareColors.size === 1)
		return true;
	return false;
}

/*
	It virtually tests all possible moves for the player's pieces to determine whether at
	least one legal move exists. By cross-referencing this result with the King's safety status,
	it diagnoses the game state (valid, check, checkmate, or stalemate)
*/

export function evaluateGameStatus(gameState: GameState): 'valid' | 'invalid' | 'check' | 'mate' | 'stalemate' | 'draw' {
	let hasValidMoves = false;

	for (let r1 = 0; r1 < 8; r1++)
	{
		for (let c1 = 0; c1 < 8; c1++)
		{
			const piece = gameState.board[r1][c1];
			
			if (piece && piece.color === gameState.turn)
			{
				for (let r2 = 0; r2 < 8; r2++)
				{
					for (let c2 = 0; c2 < 8; c2++)
					{
						const testMove: MoveAction = { 
							from: { row: r1, col: c1 }, 
							to: { row: r2, col: c2 } 
						};
						if (piece.type === PieceType.PAWN && (r2 === 0 || r2 === 7))
							testMove.promotion = PieceType.QUEEN; 
						if (isValidMove(gameState, testMove))
						{
							hasValidMoves = true;
							break;
						}
					}
					if (hasValidMoves)
						break;
				}
			}
			if (hasValidMoves)
				break;
		}
		if (hasValidMoves)
			break;
	}

	if (gameState.halfMoveClock >= 100 || hasInsufficientMaterial(gameState.board))
		return 'draw';
	const inCheck = isCurrentKingInCheck(gameState);

	if (hasValidMoves)
		return inCheck ? 'check' : 'valid';
	else
		return inCheck ? 'mate' : 'stalemate';
}

export function processMove(gameSate: GameState, move: MoveAction, fenHistory: string[] = []): MoveResponse {
	const uci = moveToUCI(move);

	if (!isValidMove(gameSate, move))
	{
		return {
				fen : gameSateToFen(gameSate),
				uci : uci,
				status: 'invalid'
		}
	}

	const newGameState = executeMove(gameSate, move);
	let status = evaluateGameStatus(newGameState);
	const newFEN = gameSateToFen(newGameState);
	const getPosition = (fen: string) => fen.split(' ').slice(0, 4).join(' ');
	const newPosition = getPosition(newFEN);
	let repetition = 1;
	for (const oldfen of fenHistory)
	{
		if (getPosition(oldfen) === newPosition)
			repetition++;
	}
	if (repetition >= 3)
		status = 'draw';

	return {fen: newFEN, uci: uci, status: status};
}