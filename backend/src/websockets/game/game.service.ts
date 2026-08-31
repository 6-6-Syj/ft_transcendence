import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { GameResult } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { FENToGameState, UCIToMove } from '../../validation-move/utils';
import { processMove, evaluateGameStatus } from '../../validation-move/game-manager';

@Injectable()
export class GameService {
  private readonly logger = new Logger(GameService.name);

  constructor(private prisma: PrismaService) {}

  async playMove(gameId: number, uciMove: string, playerId: number) {
    const game = await this.prisma.game.findUnique({
      where: { id: gameId },
    });

    if (!game)
      throw new BadRequestException('Game not found');
    if (game.result !== 'ONGOING')
      throw new BadRequestException('Game is over.');
    if (playerId !== game.whiteId && playerId !== game.blackId)
      throw new BadRequestException('You are not a player in this game');

    const now = new Date();
    const isWhiteTurn = game.activeColor === 'WHITE';
    const playerColor = playerId === game.whiteId ? 'WHITE' : 'BLACK';
    if (game.whiteId !== game.blackId && game.activeColor !== playerColor)
      throw new BadRequestException('It is not your turn');
    let elapsedMs = 0;

    if (game.moves.length <= 1)
      elapsedMs = 0;
    else
      elapsedMs = now.getTime() - game.turnStartedAt.getTime();

    let newWhiteTime = game.whiteTimeMs;
    let newBlackTime = game.blackTimeMs;

    if (isWhiteTurn)
      newWhiteTime -= elapsedMs;
    else newBlackTime -= elapsedMs;

    if (isWhiteTurn && newWhiteTime <= 0) {
      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.game.updateMany({
          where: { id: gameId, result: 'ONGOING', activeColor: game.activeColor },
          data: { result: 'BLACK_WIN', whiteTimeMs: 0 },
        });
        if (updated.count === 0) return;
        await tx.user.updateMany({
          where: { id: { in: [game.whiteId, game.blackId] } },
          data: { activity: 'AVAILABLE' },
        });
      });
      return { status: 'timeout', winnerId: game.blackId };
    }
    else if (!isWhiteTurn && newBlackTime <= 0) {
      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.game.updateMany({
          where: { id: gameId, result: 'ONGOING', activeColor: game.activeColor },
          data: { result: 'WHITE_WIN', blackTimeMs: 0 },
        });
        if (updated.count === 0) return;
        await tx.user.updateMany({
          where: { id: { in: [game.whiteId, game.blackId] } },
          data: { activity: 'AVAILABLE' },
        });
      });
      return { status: 'timeout', winnerId: game.whiteId };
    }

    const currentFEN = game.fen[game.fen.length - 1];
    const gameState = FENToGameState(currentFEN);
    const moveAction = UCIToMove(uciMove);
    const response = processMove(gameState, moveAction, game.fen);

    if (response.status === 'invalid')
      throw new BadRequestException('ilegal move');

    const incrementMS = game.incrementMs;
    if (game.moves.length >= 2)
    {
      if (isWhiteTurn)
        newWhiteTime += incrementMS;
      else
        newBlackTime += incrementMS;
    }

    let newResult: GameResult = 'ONGOING';
    if (response.status === 'mate')
      newResult = gameState.turn === 'w' ? 'WHITE_WIN' : 'BLACK_WIN';
    else if (response.status === 'stalemate' || response.status === 'draw')
      newResult = 'DRAW';

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.game.updateMany({
        where: { id: gameId, result: 'ONGOING', activeColor: game.activeColor },
        data: {
          fen: { push: response.fen },
          moves: { push: response.uci },
          result: newResult,
          whiteTimeMs: newWhiteTime,
          blackTimeMs: newBlackTime,
          turnStartedAt: now,
          activeColor: isWhiteTurn ? 'BLACK' : 'WHITE',
        },
      });

      if (updated.count === 0)
        throw new BadRequestException('Move rejected: game state changed');

      if (newResult !== 'ONGOING')
      {
        await tx.user.updateMany({
          where: { id: { in: [game.whiteId, game.blackId] } },
          data: { activity: 'AVAILABLE' },
        });
      }
    });

    this.logger.log(
      `Move played: ${uciMove} in gameId=${gameId}, status=${response.status}`,
    );
    return { ...response, gameId, whiteTimeMs: newWhiteTime, blackTimeMs: newBlackTime, turnStartedAt: now, activeColor: isWhiteTurn ? 'BLACK' : 'WHITE', moveCount: game.moves.length + 1 };
  }

  async claimTimeout(gameId: number, claimerId: number) {
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });
    if (!game)
      throw new BadRequestException('Game not found');
    if (game.result !== 'ONGOING')
      throw new BadRequestException('Game is over.');
    if (claimerId !== game.whiteId && claimerId !== game.blackId)
      throw new BadRequestException();
    if (game.moves.length <= 1)
      throw new BadRequestException('Timers have not started yet.');
    const now = new Date();
    const isWhiteTurn = game.activeColor === 'WHITE';
    const elapsedMs = now.getTime() - game.turnStartedAt.getTime();

    if (isWhiteTurn && game.whiteTimeMs - elapsedMs <= 0) {
      const applied = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.game.updateMany({
          where: { id: gameId, result: 'ONGOING', activeColor: game.activeColor },
          data: { result: 'BLACK_WIN', whiteTimeMs: 0 },
        });
        if (updated.count === 0) return false;
        await tx.user.updateMany({
          where: { id: { in: [game.whiteId, game.blackId] } },
          data: { activity: 'AVAILABLE' },
        });
        return true;
      });
      if (!applied)
        throw new BadRequestException('Move rejected: game state changed');
      return { success: true, winnerId: game.blackId };
    }

    if (!isWhiteTurn && game.blackTimeMs - elapsedMs <= 0) {
      const applied = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.game.updateMany({
          where: { id: gameId, result: 'ONGOING', activeColor: game.activeColor },
          data: { result: 'WHITE_WIN', blackTimeMs: 0 },
        });
        if (updated.count === 0) return false;
        await tx.user.updateMany({
          where: { id: { in: [game.whiteId, game.blackId] } },
          data: { activity: 'AVAILABLE' },
        });
        return true;
      });
      if (!applied)
        throw new BadRequestException('Move rejected: game state changed');
      return { success: true, winnerId: game.whiteId };
    }

    throw new BadRequestException("Opponent's time is not exhausted yet.");
  }

  async resignGame(gameId: number, resigningUserId: number) {
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });

    if (!game)
      throw new BadRequestException('Game not found');
    if (game.result !== 'ONGOING')
      throw new BadRequestException('Game is already over');

    if (resigningUserId !== game.whiteId && resigningUserId !== game.blackId)
      throw new BadRequestException('You are not a player in this game');

    const resultColor =
      resigningUserId === game.whiteId ? 'BLACK_WIN' : 'WHITE_WIN';
    const winnerId =
      resigningUserId === game.whiteId ? game.blackId : game.whiteId;

    const applied = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.game.updateMany({
        where: { id: gameId, result: 'ONGOING' },
        data: { result: resultColor },
      });
      if (updated.count === 0) return false;
      await tx.user.updateMany({
        where: { id: { in: [game.whiteId, game.blackId] } },
        data: { activity: 'AVAILABLE' },
      });
      return true;
    });

    if (!applied)
      throw new BadRequestException('Game is already over');

    this.logger.log(`[WS] Player ${resigningUserId} resigned gameId=${gameId}`);
    return { winnerId };
  }

  async acceptDraw(gameId: number, acceptingUserId: number) {
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });

    if (!game)
      throw new BadRequestException('Game not found');
    if (game.result !== 'ONGOING')
      throw new BadRequestException('Game is already over');

    if (acceptingUserId !== game.whiteId && acceptingUserId !== game.blackId)
      throw new BadRequestException('You are not a player in this game');

    const applied = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.game.updateMany({
        where: { id: gameId, result: 'ONGOING' },
        data: { result: 'DRAW' },
      });
      if (updated.count === 0) return false;
      await tx.user.updateMany({
        where: { id: { in: [game.whiteId, game.blackId] } },
        data: { activity: 'AVAILABLE' },
      });
      return true;
    });

    if (!applied)
      throw new BadRequestException('Game is already over');

    this.logger.log(`[WS] Players agreed to a draw for gameId=${gameId}`);
    return { success: true };
  }

  async assertPlayerInOngoingGame(gameId: number, userId: number) {
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });
    if (!game)
      throw new BadRequestException('Game not found');
    if (game.result !== 'ONGOING')
      throw new BadRequestException('Game is already over');
    if (userId !== game.whiteId && userId !== game.blackId)
      throw new BadRequestException('You are not a player in this game');
  }

  async undoMove(gameId: number, playerId: number) {
    const game = await this.prisma.game.findUnique({ where: { id: gameId } });

    if (!game) throw new BadRequestException('Game not found');
    if (game.whiteId !== game.blackId)
      throw new BadRequestException('Takeback is only available against the bot');
    if (playerId !== game.whiteId)
      throw new BadRequestException('You are not a player in this game');
    if (game.result !== 'ONGOING')
      throw new BadRequestException('Game is over.');
    if (game.fen.length < 3) throw new BadRequestException('Nothing to take back');

    const n = game.fen.length;
    const m = game.moves.length;
    const fen = game.fen.slice(0, -2);
    const moves = game.moves.slice(0, -2);
    const currentFEN = fen[fen.length - 1];
    const status = evaluateGameStatus(FENToGameState(currentFEN));
    const undone = [
      { uci: game.moves[m - 1], toFen: game.fen[n - 2] },
      { uci: game.moves[m - 2], toFen: game.fen[n - 3] },
    ];
    const updated = await this.prisma.game.updateMany({
      where: {
        id: gameId,
        result: 'ONGOING',
        turnStartedAt: game.turnStartedAt,
      },
      data: {
        fen: { set: fen },
        moves: { set: moves },
        result: 'ONGOING',
      },
    });

    if (updated.count === 0)
      throw new BadRequestException('Takeback rejected: game state changed');

    this.logger.log(
      `Takeback in gameId=${gameId}, back to ply ${moves.length} (status=${status})`,
    );
    return { gameId, fen: currentFEN, status, undone };
  }

}
