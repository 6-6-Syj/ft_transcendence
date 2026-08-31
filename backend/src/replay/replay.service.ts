import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class ReplayService {
  constructor(private prisma: PrismaService) {}

  async getReplayData(gameId: number) {
    if (!Number.isInteger(gameId) || gameId <= 0 || gameId > 2147483647) {
      return { game: null };
    }

    const game = await this.prisma.game.findUnique({
      where: { id: gameId },
      include: {
        white: { select: { username: true } },
        black: { select: { username: true } },
      },
    });

    if (!game) {
      return { game: null };
    }

    return {
      game: {
        fen: game.fen,
        moves: game.moves,
        whiteUsername: game.white?.username ?? 'Unknown',
        blackUsername: game.black?.username ?? 'Unknown',
        result: game.result,
      },
    };
  }
}
