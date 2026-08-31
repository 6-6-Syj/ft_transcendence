import {
  Injectable,
  BadRequestException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class InvitationService {
  private readonly logger = new Logger(InvitationService.name);

  constructor(private prisma: PrismaService) {}

  async getUserActivity(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { activity: true },
    });
    return user?.activity;
  }

  async areStillFriends(user1Id: number, user2Id: number) {
    const existingFriendship = await this.prisma.friendship.findFirst({
      where: {
        status: 'accepted',
        OR: [
          { requesterId: user1Id, receiverId: user2Id },
          { requesterId: user2Id, receiverId: user1Id },
        ],
      },
    });
    return !!existingFriendship;
  }

  async areBlocked(user1Id: number, user2Id: number) {
    const existingBlock = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: user1Id, blockedId: user2Id },
          { blockerId: user2Id, blockedId: user1Id },
        ],
      },
    });
    return !!existingBlock;
  }

  async getUsernameById(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { username: true },
    });
    return user?.username ?? 'Opponent';
  }

  async createPendingMatch(
    requesterId: number,
    receiverId: number,
    initialTimeSecs: number,
    incrementMs: number,
  ) {
    return this.prisma.game.create({
      data: {
        whiteId: requesterId,
        blackId: receiverId,
        result: 'ONGOING',
        status: 'PENDING',
        fen: ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'],
        moves: [],
        initialTimeSecs,
        incrementMs,
        whiteTimeMs: initialTimeSecs * 1000,
        blackTimeMs: initialTimeSecs * 1000,
        activeColor: 'WHITE',
        turnStartedAt: new Date(),
      },
    });
  }

  async getGameById(gameId: number) {
    return this.prisma.game.findUnique({
      where: { id: gameId },
    });
  }

  async acceptPendingMatch(gameId: number, accepterId: number) {
    const game = await this.prisma.game.findUnique({
      where: { id: gameId },
    });

    if (!game) {
      throw new NotFoundException('Game not found');
    }

    if (game.status !== 'PENDING') {
      throw new BadRequestException('Game is no longer available');
    }

    if (game.blackId !== accepterId) {
      throw new BadRequestException('You are not invited to this game');
    }

    return await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: {
          id: { in: [game.whiteId, game.blackId] },
          activity: { not: 'IN_GAME' },
        },
        data: { activity: 'IN_GAME' },
      });

      if (updated.count !== 2) {
        throw new BadRequestException('One player is already in a game');
      }

      const updatedGame = await tx.game.update({
        where: { id: gameId },
        data: {
          status: 'ACTIVE',
          turnStartedAt: new Date(),
        },
      });

      this.logger.log(
        `Pending match accepted gameId=${gameId} white=${updatedGame.whiteId} black=${updatedGame.blackId}`,
      );

      return updatedGame;
    });
  }

  async getUserGames(userId: number) {
    return this.prisma.game.findMany({
      where: {
        result: 'ONGOING',
        OR: [{ whiteId: userId }, { blackId: userId }],
      },
    });
  }

  async getPendingGameByUsers(user1Id: number, user2Id: number) {
    return this.prisma.game.findFirst({
      where: {
        status: 'PENDING',
        OR: [
          { whiteId: user1Id, blackId: user2Id },
          { whiteId: user2Id, blackId: user1Id },
        ],
      },
    });
  }

  async getPendingGamesByUser(userId: number) {
    return this.prisma.game.findMany({
      where: {
        status: 'PENDING',
        OR: [{ whiteId: userId }, { blackId: userId }],
      },
    });
  }

  async cancelMatch(gameId: number, tx?: Prisma.TransactionClient) {
    const run = async (client: Prisma.TransactionClient) => {
      const game = await client.game.findUnique({
        where: { id: gameId },
        select: { whiteId: true, blackId: true, status: true },
      });

      if (!game || game.status !== 'PENDING') {
        return false;
      }

      const deleted = await client.game.deleteMany({
        where: { id: gameId, status: 'PENDING' },
      });

      if (deleted.count === 0) {
        return false;
      }

      await client.user.updateMany({
        where: { id: { in: [game.whiteId, game.blackId] } },
        data: { activity: 'AVAILABLE' },
      });

      this.logger.log(`Pending match cancelled gameId=${gameId}`);
      return true;
    };

    if (tx) {
      return run(tx);
    }
    return this.prisma.$transaction((trx) => run(trx));
  }

  async abortActiveGame(gameId: number) {
    return await this.prisma.$transaction(async (tx) => {
      const game = await tx.game.findUnique({
        where: { id: gameId },
        select: { whiteId: true, blackId: true },
      });

      if (!game) {
        return false;
      }

      await tx.game.delete({ where: { id: gameId } });

      await tx.user.updateMany({
        where: { id: { in: [game.whiteId, game.blackId] } },
        data: { activity: 'AVAILABLE' },
      });

      this.logger.log(`Active game aborted/deleted gameId=${gameId}`);
      return true;
    });
  }
}
