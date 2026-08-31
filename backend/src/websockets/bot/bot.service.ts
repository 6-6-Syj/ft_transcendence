import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class BotService {
	private readonly logger = new Logger(BotService.name);

	constructor(private prisma: PrismaService) {}

	async createBotGame(userId: number) {
		const BOT_CLOCK_MS = 86_400_000; // 1 day, effectively untimed
		const game = await this.prisma.game.create({
			data: {
				whiteId: userId,
				blackId: userId,
				result: 'ONGOING',
				fen: ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'],
				moves: [],
				initialTimeSecs: BOT_CLOCK_MS / 1000,
				whiteTimeMs: BOT_CLOCK_MS,
				blackTimeMs: BOT_CLOCK_MS,
				activeColor: 'WHITE',
				turnStartedAt: new Date(),
			},
		});

		this.logger.log(`Bot game created gameId=${game.id} user=${userId}`);
		return game;
	}

	async deleteBotGame(gameId: number, userId: number) {
		const game = await this.prisma.game.findUnique({
			where: { id: gameId },
			select: { whiteId: true, blackId: true },
		});

		if (!game || game.whiteId !== game.blackId || game.whiteId !== userId) {
			return false;
		}

		await this.prisma.game.delete({ where: { id: gameId } });
		this.logger.log(`Bot game deleted gameId=${gameId}`);
		return true;
	}

	async deleteUserBotGames(userId: number) {
		const result = await this.prisma.game.deleteMany({
			where: { whiteId: userId, blackId: userId },
		});

		if (result.count > 0) {
			this.logger.log(
				`Deleted ${result.count} orphaned bot game(s) for userId=${userId}`,
			);
		}
		return result.count;
	}
}
