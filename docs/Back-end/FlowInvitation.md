# Game Invitation and Match Flow

1. **User A** (ID: 1) and **User B** (ID: 2) are connected to the website.

   * The Presence Service knows they are online.
   * Database status: `online`.

2. **User A** clicks **"Challenge B"**.

   * React sends an `invite_game` event.
   * The server finds B's socket and sends a `game_invitation` event.

3. A popup appears on **User B's** screen.

   * B clicks **"Accept"**.
   * React sends an `accept_game` event.

4. The server starts the game.

   * A new Game record is created in the database.
   * Both users' statuses are changed to `in_game`.
   * Both users are added to a room named `game_42`.
   * The server sends a `game_start` event to both players.

5. The game screen (Babylon.js) opens on both computers.

6. **User A** makes a move.

   * React sends a `make_move` event.
   * The server saves the move in the database.
   * The server uses `client.to(roomId).emit()` to send the move.
   * Only **User B** receives the move update.

7. **User B** loses the game.

   * React sends an `end_game` event.

8. The server finishes the match.

   * Both users' statuses are changed back to `online`.
   * The game room is removed.
