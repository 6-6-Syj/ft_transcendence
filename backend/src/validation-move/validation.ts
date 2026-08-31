
import { Board, GameState, MoveAction, PieceType, Position, Color } from './types';
import { cloneBoard } from './utils';

export function isMoveCoherent(gameState: GameState, move: MoveAction): boolean {
	if (move.from.row < 0 || move.from.row > 7 || move.from.col < 0 || move.from.col > 7 ||
		move.to.row < 0 || move.to.row > 7 || move.to.col < 0 || move.to.col > 7)
		return false;
	
	const pieceToMove = gameState.board[move.from.row][move.from.col];
	const target = gameState.board[move.to.row][move.to.col];

	if (!pieceToMove)
		return false;
	if (pieceToMove.color !== gameState.turn)
		return false;
	if (target && target.color === pieceToMove.color)
		return false;
	if (move.from.row === move.to.row && move.from.col === move.to.col)
		return false;
	return true;
}

function isPathClear(board: Board, from: Position, to: Position): boolean {
	const rowDirection = Math.sign(to.row - from.row);
	const colDirection = Math.sign(to.col - from.col);

	let currentRow = from.row + rowDirection;
	let currentCol = from.col + colDirection;

	while (currentRow !== to.row || currentCol !== to.col)
	{
		if (board[currentRow][currentCol] !== null)
				return false;
		currentCol += colDirection;
		currentRow += rowDirection;
	}
	return true;
}

/*
	The pawn has three distinct moves:
		- Advance one square: Only if the destination square is empty
		- Advance two squares: Only if it is on its starting rank and the two squares in front of it are empty
		- Capture diagonally: Only if an opponent's piece is there
	White moves up towards 0 and Black moves down towards 7; the direction depends on the color
*/

function isPawnPseudoLegal(gameState: GameState, move: MoveAction): boolean {
	const piece = gameState.board[move.from.row][move.from.col]!;
	const rowDiff = move.to.row - move.from.row;
	const colDiff = move.to.col - move.from.col;
	const colAbs = Math.abs(colDiff);
	const direction = piece.color === Color.WHITE ? -1 : 1;
	const startRow = piece.color === Color.WHITE ? 6 : 1;

	if (colDiff === 0 && rowDiff === direction)
	{
		if (gameState.board[move.to.row][move.to.col] === null)
			return true;
	}
	if (colDiff === 0 && rowDiff === direction * 2 && move.from.row === startRow)
	{
		const intermediateRaw = move.from.row + direction;
		if (gameState.board[intermediateRaw][move.to.col] === null 
			&& gameState.board[move.to.row][move.to.col] === null)
			return true;
	}
	if (colAbs === 1 && rowDiff === direction)
	{
		const target = gameState.board[move.to.row][move.to.col];
		if (target !== null)
			return true;
		if (gameState.enPassantTarget !== null && gameState.enPassantTarget.col === move.to.col
			&& gameState.enPassantTarget.row === move.to.row)
			return true;
	}
	return false;
}

/*
	This function checks the rules for castling:
	- The player's castling rights must be valid
	- The path between the King and the Rook must be clear
	- The King must not be in check
	- The King must not pass through a square controlled by the opponent
*/

function isCastlingValid(gameState: GameState, move: MoveAction): boolean {
	const piece = gameState.board[move.from.row][move.from.col]!;
	const isKingside = move.to.col > move.from.col;
	const row = move.from.row;

	if (piece.color === Color.WHITE)
	{
		if (isKingside && !gameState.castling.wK)
			return false;
		if (!isKingside && !gameState.castling.wQ)
			return false;
	}
	else
	{
		if (isKingside && !gameState.castling.bK)
			return false;
		if (!isKingside && !gameState.castling.bQ)
			return false;
	}

	const rookCol = isKingside ? 7 : 0;
	const step = isKingside ? 1 : -1;

	for (let c = move.from.col + step; c !== rookCol; c += step)
	{
		if (gameState.board[row][c] !== null)
			return false;
	}

	const enemyColor = piece.color === Color.WHITE ? Color.BLACK : Color.WHITE;
	if (isSquareAttacked(gameState.board,  {row, col: move.from.col}, enemyColor))
		return false;
	if (isSquareAttacked(gameState.board, { row, col: move.from.col + step }, enemyColor))
		return false;
	return true;
}

/*
	This function verifies that the move complies solely with the piece's geometry and physics,
	without regard for the King's safety status.
*/

export function isPseudoLegalMove(gameState: GameState, move: MoveAction): boolean {
	const piece = gameState.board[move.from.row][move.from.col]!;
	const rowDiff = move.to.row - move.from.row;
	const colDiff = move.to.col - move.from.col;
	const rowAbs = Math.abs(rowDiff);
	const colAbs = Math.abs(colDiff);

	switch (piece.type)
	{
		case PieceType.PAWN:
			return isPawnPseudoLegal(gameState, move);

		case PieceType.KNIGHT:
			if ((rowAbs === 2 && colAbs === 1) || (rowAbs === 1 && colAbs === 2)) {
				return true;
			}
			return false;

		case PieceType.BISHOP:
			if (Math.abs(move.to.row - move.from.row) !== Math.abs(move.to.col - move.from.col))
				return false;
			return isPathClear(gameState.board, move.from, move.to);

		case PieceType.ROOK:
			if (move.to.row !== move.from.row && move.to.col !== move.from.col)
				return false;
			return isPathClear(gameState.board, move.from, move.to)
		
		case PieceType.QUEEN:
			const isDiagonal = Math.abs(move.to.row - move.from.row) === Math.abs(move.to.col - move.from.col);
			const isStraight = move.to.row === move.from.row || move.to.col === move.from.col;
			if (!isDiagonal && !isStraight)
				return false;
			return isPathClear(gameState.board, move.from, move.to)
		
		case PieceType.KING:
			if (rowAbs <= 1 && colAbs <= 1)
				return true;
			if (rowAbs === 0 && colAbs === 2)
				return isCastlingValid(gameState, move);
			return false;

		default:
			return false;
	}
}

/*
	This function will check each square on the board and see if an enemy piece
	can attack the target square (our King's square).
*/

export function isSquareAttacked(board: Board, target: Position, playerColor: Color): boolean {
	for (let row = 0; row < 8; row++)
	{
		for (let col = 0; col < 8; col++)
		{
			const piece = board[row][col];
			if (!piece || piece.color !== playerColor)
				continue;
			const rowDiff = target.row - row;
			const colDiff = target.col - col;
			switch (piece.type)
			{
				case PieceType.PAWN:
					const direction = playerColor === Color.WHITE ? -1 : 1;
					if (rowDiff === direction && Math.abs(colDiff) == 1)
						return true;
					break;
				case PieceType.KING:
					if (Math.abs(rowDiff) <= 1 && Math.abs(colDiff) <= 1)
						return true;
					break;
				case PieceType.QUEEN:
					const isStraight = rowDiff === 0 || colDiff === 0;
					const isDiag = Math.abs(rowDiff) === Math.abs(colDiff);
					if ((isStraight || isDiag) && isPathClear(board, {row, col}, target))
						return true;
					break;
				case PieceType.BISHOP:
					if (Math.abs(rowDiff) === Math.abs(colDiff) && isPathClear(board, {row, col}, target))
						return true;
					break;
				case PieceType.KNIGHT:
					if ((Math.abs(rowDiff) === 2 && Math.abs(colDiff) === 1)
						|| (Math.abs(rowDiff) === 1 && Math.abs(colDiff) === 2))
						return true;
					break;
				case PieceType.ROOK:
					if ((rowDiff === 0 || colDiff === 0) && isPathClear(board, {row, col}, target))
						return true;
					break;
			}
		}
	}
	return false;
}

/*
	In this function, a clone of the board is created, and the king belonging to the player
	whose turn it is is located. Then, the isSquareAttacked function is called for the king's square.
*/

function isKingInCheckAfterMove(gameState: GameState, move: MoveAction): boolean {
	const simulatedBoard = cloneBoard(gameState.board);
	const pieceToMove = simulatedBoard[move.from.row][move.from.col]!;
	const isEnPassant = pieceToMove.type === PieceType.PAWN && Math.abs(move.to.col - move.from.col) === 1 
						&& simulatedBoard[move.to.row][move.to.col] === null;

	simulatedBoard[move.to.row][move.to.col] = pieceToMove;
	simulatedBoard[move.from.row][move.from.col] = null;

	if (isEnPassant)
		simulatedBoard[move.from.row][move.to.col] = null;

	let kingPosition: Position | null = null;
	for (let r = 0; r < 8; r++)
	{
		for (let c = 0; c < 8; c++)
		{
			const piece = simulatedBoard[r][c];
			if (piece && piece.type === PieceType.KING && piece.color === gameState.turn)
			{
				kingPosition = { row: r, col: c};
				break;
			}
		}
		if (kingPosition)
			break;
	}
	if (!kingPosition)
		return false;

	const enemyColor = gameState.turn === Color.WHITE ? Color.BLACK : Color.WHITE;
	return isSquareAttacked(simulatedBoard, kingPosition, enemyColor);
}

function isPromotionValid(gameState: GameState, move: MoveAction): boolean {
	const piece = gameState.board[move.from.row][move.from.col]!;
	const isPawn = piece.type === PieceType.PAWN;
	const isPromotionRank = (piece.color === Color.WHITE && move.to.row === 0) || (piece.color === Color.BLACK && move.to.row === 7);
	const allowedPromotions = [PieceType.QUEEN, PieceType.ROOK, PieceType.BISHOP, PieceType.KNIGHT];

	if (move.promotion && !allowedPromotions.includes(move.promotion))
		return false;
	if (isPawn && isPromotionRank && !move.promotion)
		return false;
	if ((!isPawn || !isPromotionRank) && move.promotion)
		return false;
	return true;
}

export function isValidMove(gameState: GameState, move: MoveAction): boolean {
	if (!isMoveCoherent(gameState, move))
		return false;
	if (!isPseudoLegalMove(gameState, move))
		return false;
	if (isKingInCheckAfterMove(gameState, move))
		return false;
	if (!isPromotionValid(gameState, move))
		return false;
	return true;
}
