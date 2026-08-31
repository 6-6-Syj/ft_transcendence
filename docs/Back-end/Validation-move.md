# Move validator

## Overview

The Move Validator acts as the referee and the central brain of our multiplayer architecture. It rests on the fundamental security principle "Never trust the client". The role of this module is to prevent cheating and desynchronization. When a player attempts an action through the 3D interface, this engine intercepts the request, recomputes the board physics server-side, and verifies the legality of the move before authorizing it and broadcasting it to the opponent.

## Architecture

### Array:
- Using a 1D array (64 squares):
	- Advantage: A move becomes a simple addition or subtraction. For example, moving one square north is equivalent to `index - 8`.

```typescript
type Board = (Piece | null)[]; // The array will hold either pieces or empty squares

const live_board: Board = Array(64).fill(null); // Creating a 64-slot array filled with null values
```

### Pieces:
- Each occupied square contains a Piece object.

```typescript
export enum Color
{
	WHITE = 'w',
	BLACK = 'b'
}

export enum PieceType
{
	PAWN = 'p', KNIGHT = 'n', BISHOP = 'b',
	ROOK = 'r', QUEEN = 'q', KING = 'k'
}

export interface Piece
{
	type: PieceType;
	color: Color;
}
```

### Game State:
- A game's state will be managed by an interface. The global game state is the exact object representation of the FEN notation.

```typescript
export interface GameState
{
	board: Board; // The current state of the 64 squares
	turn: Color; // Whose turn is it to play?
	castling: // remaining castling rights
	{
		wK: boolean, wQ: boolean, // White: kingside (King), queenside (Queen)
		bK: boolean, bQ: boolean  // Black: kingside (King), queenside (Queen)
	};
	enPassantTarget: number | null; // The index (0-63) of the en passant target square, otherwise null
	halfMoveClock: number;          // Counter for the 50-move rule
	fullMoveNumber: number;         // Current move number
}
```

### The move request:
- The data packet the validator receives from the WebSocket Gateway is also an interface.

```typescript
export interface MoveAction
{
	from: number; // Starting index
	to: number; // Destination index
	promotion?: PieceType;    // Only if a pawn reaches the last rank
}
```

## How a move validation unfolds

- Step 1: Is the move coherent?
	- Is it really this color's turn to play?
	- Does the starting square `move.from` actually contain a piece?
	- Does that piece's color match the current player?
	- Does the destination square `move.to` contain a piece of the same color?

- Step 2: The engine verifies whether the piece is physically allowed to move to the destination square.
	- The engine computes the difference between the destination index and the starting index.
	- For sliding pieces (Bishop, Rook, Queen), the engine inspects every square crossed on the board. If a square is not empty, the trajectory is blocked.
	- The Knight only validates its destination square, since it is allowed to jump over other pieces.

- Step 3: Check simulation
	- We must check that, when moving a piece, we don't put our own king in check, or that it isn't already in check.

- Step 4: If the move passes step 3, it is accepted. The engine updates the `GameState`.
	- Move the piece on the main array and remove the captured piece.
	- Update the castling rights and the En Passant target square.
	- Increment the counters.
	- Flip the turn.

#### Sources:
https://fr.wikipedia.org/wiki/R%C3%A8gles_du_jeu_d%27%C3%A9checs

https://www.typescripttutorial.net/
