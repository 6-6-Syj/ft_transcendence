export enum Color
{
	WHITE = 'w',
	BLACK = 'b'
}

export enum PieceType
{
	PAWN = 'p',
	KNIGHT = 'n',
	ROOK = 'r',
	BISHOP = 'b',
	KING = 'k',
	QUEEN = 'q',
}

export interface Piece
{
	type: PieceType;
	color: Color;
}

export interface Position
{
	row: number;
	col: number;
}

export interface MoveAction
{
	from: Position;
	to: Position;
	promotion?: PieceType
}

export interface GameState
{
	board: Board;
	turn: Color;
	castling:
	{
		wK: boolean, wQ: boolean, bK: boolean, bQ: boolean
	};
	enPassantTarget: Position | null;
	halfMoveClock: number;
	fullMoveClock: number;
}

export interface MoveResponse {
	fen: string;
	uci: string;
	status: 'valid' | 'invalid' | 'check' | 'mate' | 'stalemate' | 'draw';
}

export type Board = (Piece | null)[][];