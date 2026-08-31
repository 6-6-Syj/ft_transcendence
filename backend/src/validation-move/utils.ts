import { Board, Color, PieceType, Piece, MoveAction, GameState, Position} from "./types";


export function createInitialBoard(): Board {
	const board: Board = [];
	const initial = [
		'rnbqkbnr',
		'pppppppp',
		'........',
		'........',
		'........',
		'........',
		'PPPPPPPP',
		'RNBQKBNR'
	];
	for (let row = 0; row < 8; row++) {
		const currentRow: (Piece | null)[] = [];
		for (let col = 0; col < 8; col++) {
			const char = initial[row][col];
			if (char === '.') {
				currentRow.push(null);
			} else {
				currentRow.push({
					type: char.toLowerCase() as PieceType,
					color: char === char.toUpperCase() ? Color.WHITE : Color.BLACK
				});
			}
		}
		board.push(currentRow);
	}
	return board;
}

export function cloneBoard(board: Board): Board{
	return board.map(row => row.map(piece => piece ? { ...piece } : null));
}

export function moveToUCI(move: MoveAction): string {
	const letters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
	
	const fromCol = letters[move.from.col];
	const toCol = letters[move.to.col];
	const fromRow = String(8 - move.from.row);
	const toRow = String(8 - move.to.row);
	
	const promotion = move.promotion ? move.promotion : '';

	return `${fromCol}${fromRow}${toCol}${toRow}${promotion}`;
}

export function UCIToMove(UCI: string): MoveAction {
	const fromCol = UCI.charCodeAt(0) - 97;
	const fromRow = 8 - parseInt(UCI[1]);
	const toCol = UCI.charCodeAt(2) - 97;
	const toRow = 8 - parseInt(UCI[3]);
	const promotion = UCI.length === 5 ? (UCI[4] as PieceType) : undefined;

	return {
		from: { row: fromRow, col: fromCol },
		to: { row: toRow, col: toCol },
		promotion: promotion
	}
}

export function gameSateToFen(gameState: GameState): string {
	let FENBoard = '';

	for (let r = 0; r < 8; r++)
	{
		let emptyCount = 0;
		for (let c = 0; c < 8; c++)
		{
			const piece = gameState.board[r][c];
			if (piece)
			{
				if (emptyCount > 0)
				{
					FENBoard += emptyCount;
					emptyCount = 0;
				}
				FENBoard += piece.color === 'w' ? piece.type.toUpperCase() : piece.type;
			}
			else
				emptyCount++;
		}
		if (emptyCount > 0)
			FENBoard += emptyCount;
		if (r < 7)
			FENBoard += '/';
	}
	const turn = gameState.turn;
	let castling = '';
	if (gameState.castling.wK)
		castling += 'K';
	if (gameState.castling.wQ)
		castling += 'Q';
	if (gameState.castling.bK)
		castling += 'k';
	if (gameState.castling.bQ)
		castling += 'q';
	if (castling === '')
		castling = '-';
	let ep = '-';
	if (gameState.enPassantTarget)
	{
		const letters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
		ep = letters[gameState.enPassantTarget.col] + (8 - gameState.enPassantTarget.row);
	}
	return `${FENBoard} ${turn} ${castling} ${ep} ${gameState.halfMoveClock} ${gameState.fullMoveClock}`;
}

export function FENToGameState(FEN: string): GameState {
	const parts = FEN.split(' ');
	if (parts.length !== 6)
		throw new Error("FEN Error");

	const [boardPart, turnPart, castlingPart, epPart, halfMovePart, fullMovePart] = parts;
	const board: Board = [];
	const rows = boardPart.split('/');
	
	for (let r = 0; r < 8; r++)
	{
		const currentRow: (Piece | null)[] = [];
		const rowStr = rows[r];
		
		for (let i = 0; i < rowStr.length; i++)
		{
			const char = rowStr[i];
			if (!isNaN(parseInt(char, 10)))
			{
				const emptyCount = parseInt(char, 10);
				for (let e = 0; e < emptyCount; e++)
					currentRow.push(null);
			}
			else
			{
				currentRow.push({
					type: char.toLowerCase() as PieceType,
					color: char === char.toUpperCase() ? Color.WHITE : Color.BLACK
				});
			}
		}
		board.push(currentRow);
	}

	const turn = turnPart === 'w' ? Color.WHITE : Color.BLACK;

	const castling = {
		wK: castlingPart.includes('K'),
		wQ: castlingPart.includes('Q'),
		bK: castlingPart.includes('k'),
		bQ: castlingPart.includes('q')
	};

	let enPassantTarget: Position | null = null;
	if (epPart !== '-')
	{
		enPassantTarget = {
			row: 8 - parseInt(epPart[1], 10),
			col: epPart.charCodeAt(0) - 97
		};
	}

	const halfMoveClock = parseInt(halfMovePart, 10);
	const fullMoveClock = parseInt(fullMovePart, 10);

	return { board, turn, castling, enPassantTarget, halfMoveClock, fullMoveClock };
}