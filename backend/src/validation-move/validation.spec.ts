import { isMoveCoherent, isPseudoLegalMove, isValidMove } from './validation';
import { createInitialBoard, FENToGameState, UCIToMove } from './utils';
import { GameState, MoveAction, Color, PieceType, Board  } from './types';
import { evaluateGameStatus, processMove } from './game-manager';

function createEmptyBoard(): Board {
	const board: Board = [];
	for (let i = 0; i < 8; i++) {
		board.push(new Array(8).fill(null));
	}
	return board;
}

describe('Validation test', () => {
	let gameState: GameState;
	let emptyGameState: GameState;

	beforeEach(() => {
		gameState = {
			board: createInitialBoard(),
			turn: Color.WHITE,
			castling: { wK: true, wQ: true, bK: true, bQ: true },
			enPassantTarget: null,
			halfMoveClock: 0,
			fullMoveClock: 1,
		};

		emptyGameState = {
			board: createEmptyBoard(),
			turn: Color.WHITE,
			castling: { wK: true, wQ: true, bK: true, bQ: true },
			enPassantTarget: null,
			halfMoveClock: 0,
			fullMoveClock: 1,
		};
	});

	it('test: isMoveCoherent', () => {
		const move: MoveAction = {
			from: { row: 6, col: 4 },
			to: { row: 4, col: 4 }
		};
		expect(isMoveCoherent(gameState, move)).toBe(true);
	});

	it('test: isPseudoLegalMove', () => {
		emptyGameState.board[4][3] = { type: PieceType.ROOK, color: Color.WHITE };
		emptyGameState.board[2][3] = { type: PieceType.PAWN, color: Color.WHITE };
		
		const move: MoveAction = { from: { row: 4, col: 3 }, to: { row: 0, col: 3 } };
		expect(isPseudoLegalMove(emptyGameState, move)).toBe(false); 
	});

	it('test: isValidMove', () => {
		emptyGameState.board[7][4] = { type: PieceType.KING, color: Color.WHITE };
		emptyGameState.board[6][4] = { type: PieceType.KNIGHT, color: Color.WHITE };
		emptyGameState.board[0][4] = { type: PieceType.ROOK, color: Color.BLACK };

		const moveKnight: MoveAction = { from: { row: 6, col: 4 }, to: { row: 5, col: 6 } };

		expect(isValidMove(emptyGameState, moveKnight)).toBe(false);
	});

	it('test: en passant rule', () => {
		emptyGameState.board[3][3] = { type: PieceType.PAWN, color: Color.WHITE };
		emptyGameState.board[3][4] = { type: PieceType.PAWN, color: Color.BLACK };
		emptyGameState.enPassantTarget = { row: 2, col: 4 };

		const enPassantMove: MoveAction = { from: { row: 3, col: 3 }, to: { row: 2, col: 4 } };
		expect(isValidMove(emptyGameState, enPassantMove)).toBe(true);
	});

	it('test: castling', () => {
		emptyGameState.board[7][4] = { type: PieceType.KING, color: Color.WHITE };
		emptyGameState.board[7][7] = { type: PieceType.ROOK, color: Color.WHITE };
		emptyGameState.board[0][4] = { type: PieceType.ROOK, color: Color.BLACK };
		
		const kingsideCastling: MoveAction = { from: { row: 7, col: 4 }, to: { row: 7, col: 6 } };
		expect(isValidMove(emptyGameState, kingsideCastling)).toBe(false);
	});
});

describe('Game status test', () => {
	it('test: mate', () => {
		const state: GameState = {
			board: createEmptyBoard(),
			turn: Color.WHITE,
			castling: { wK: false, wQ: false, bK: false, bQ: false },
			enPassantTarget: null,
			halfMoveClock: 0,
			fullMoveClock: 10
		};
		state.board[7][4] = { type: PieceType.KING, color: Color.WHITE };
		state.board[6][3] = { type: PieceType.PAWN, color: Color.WHITE };
		state.board[6][4] = { type: PieceType.PAWN, color: Color.WHITE };
		state.board[6][5] = { type: PieceType.PAWN, color: Color.WHITE };
		state.board[7][0] = { type: PieceType.ROOK, color: Color.BLACK };
		
		expect(evaluateGameStatus(state)).toBe('mate');
	});

	it('test: draw', () => {
		const currentFen = '8/8/8/8/8/8/8/k1N4K w - - 0 10';
		const state = FENToGameState(currentFen);
		const moveAction = UCIToMove('c1a2');

		const fakeHistory = [
			'8/8/8/8/8/8/N7/k6K b - - 0 4',
			'8/8/8/8/8/8/8/k1N4K w - - 1 5',
			'8/8/8/8/8/8/N7/k6K b - - 0 8',
			currentFen
		];

		const response = processMove(state, moveAction, fakeHistory);
		expect(response.status).toBe('draw');
	});
});