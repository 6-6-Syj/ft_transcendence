import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { InvitationService } from '../invitation/invitation.service';

@Injectable()
export class UtilsService {
	private readonly logger = new Logger(UtilsService.name);

	constructor(
		private prisma: PrismaService,
		private invitationService: InvitationService,
	) {}

	private disconnectionTimers = new Map<number, NodeJS.Timeout>();

	private readyStages = new Map<
		number,
		{ expected: Set<number>; ready: Set<number>; deadline: number }
	>();
	private readyTimers = new Map<number, NodeJS.Timeout>();
	private static readonly READY_TIMEOUT_MS = 30000;

	openReadyStage(
		gameId: number,
		playerIds: number[],
		onExpire: () => void,
	): void {
		this.readyStages.set(gameId, {
			expected: new Set(playerIds),
			ready: new Set(),
			deadline: Date.now() + UtilsService.READY_TIMEOUT_MS,
		});

		const timer = setTimeout(() => {
			this.readyTimers.delete(gameId);
			this.readyStages.delete(gameId);
			this.logger.warn(`[WS] Connection stage timed out gameId=${gameId}`);
			onExpire();
		}, UtilsService.READY_TIMEOUT_MS);

		this.readyTimers.set(gameId, timer);
	}

	markReady(gameId: number, userId: number): 'waiting' | 'both' | 'ignored' {
		const stage = this.readyStages.get(gameId);
		if (!stage || !stage.expected.has(userId)) {
			return 'ignored';
		}

		stage.ready.add(userId);
		if (stage.ready.size < stage.expected.size) {
			this.logger.log(`[WS] Player ${userId} ready gameId=${gameId}`);
			return 'waiting';
		}

		this.closeReadyStage(gameId);
		this.logger.log(`[WS] Both players ready gameId=${gameId}`);
		return 'both';
	}

	closeReadyStage(gameId: number): void {
		const timer = this.readyTimers.get(gameId);
		if (timer) {
			clearTimeout(timer);
			this.readyTimers.delete(gameId);
		}
		this.readyStages.delete(gameId);
	}

	isInReadyStage(gameId: number): boolean {
		return this.readyStages.has(gameId);
	}

	readyMsLeft(gameId: number): number | null {
		const stage = this.readyStages.get(gameId);
		if (!stage) return null;
		return Math.max(0, stage.deadline - Date.now());
	}

	cancelDisconnectTimer(userID: number): void {
		if (this.disconnectionTimers.has(userID)) {
			clearTimeout(this.disconnectionTimers.get(userID)!);
			this.disconnectionTimers.delete(userID);
			this.logger.log(
				`[WS] Disconnection timer cancelled for the user. ${userID}`,
			);
		}
	}

	async handlePlayerDisconnection(
        userId: number,
        onForfeit: (res: {
            gameId: number;
            winnerId: number;
            loserId: number;
        }) => void,
        onCancel: (res: { gameId: number }) => void,
    ) {
        const game = await this.prisma.game.findFirst({
            where: {
                result: 'ONGOING',
                status: 'ACTIVE',
                OR: [{ whiteId: userId }, { blackId: userId }],
            },
        });

        if (!game)
			return null;

        if (this.isInReadyStage(game.id)) {
            this.closeReadyStage(game.id);
            await this.invitationService.abortActiveGame(game.id);
            this.logger.log(
                `[WS] Player ${userId} left during connection stage, match aborted gameId=${game.id}`,
            );
            return { gameId: game.id, cancelled: true };
        }

        const now = new Date();
        const isWhite = game.whiteId === userId;
        const outcome: 'cancel' | 'forfeit' =
            game.moves.length < 2 ? 'cancel' : 'forfeit';

        await this.prisma.game.updateMany({
            where: { id: game.id, result: 'ONGOING' },
            data: {
                ...(isWhite
                    ? { whiteDisconnectedAt: now }
                    : { blackDisconnectedAt: now }),
            },
        });

        this.cancelDisconnectTimer(userId);
        const timer = setTimeout(async () => {
            this.disconnectionTimers.delete(userId);

            if (outcome === 'cancel') {
                if (await this.invitationService.abortActiveGame(game.id)) {
                    this.logger.log(
                        `[WS] Player ${userId} never came back before both had moved, match aborted gameId=${game.id}`,
                    );
                    onCancel({ gameId: game.id });
                }
                return;
            }

            const winnerId = isWhite ? game.blackId : game.whiteId;
            const resultColor = isWhite ? 'BLACK_WIN' : 'WHITE_WIN';

            const forfeitUpdate = await this.prisma.game.updateMany({
                where: { id: game.id, result: 'ONGOING' },
                data: { result: resultColor },
            });
            if (forfeitUpdate.count > 0) {
                await this.prisma.user.updateMany({
                    where: { id: { in: [game.whiteId, game.blackId] } },
                    data: { activity: 'AVAILABLE' },
                });

                this.logger.log(`[WS] Forfeit confirmed for game id=${game.id}`);
                onForfeit({ gameId: game.id, winnerId, loserId: userId });
            }
        }, 30000);

        this.disconnectionTimers.set(userId, timer);
        return { gameId: game.id, cancelled: false, outcome };
    }

	async getClosedGameInfo(gameId: number, userId: number) {
		const game = await this.prisma.game.findUnique({ where: { id: gameId } });
		if (!game)
			return { status: 'gone' as const };

		if (game.whiteId === game.blackId)
			return null;
		if (game.whiteId !== userId && game.blackId !== userId)
			return null;
		if (game.result === 'ONGOING')
			return null;

		return {
			status: 'finished' as const,
			whiteId: game.whiteId,
			winnerId:
				game.result === 'WHITE_WIN'
					? game.whiteId
					: game.result === 'BLACK_WIN'
						? game.blackId
						: null,
			isDraw: game.result === 'DRAW',
		};
	}

	async getReconnectState(gameId: number, userId: number) {
		const game = await this.prisma.game.findUnique({
			where: { id: gameId },
			include: {
				white: { select: { username: true } },
				black: { select: { username: true } },
			},
		});
		if (!game || game.result !== 'ONGOING') return null;
		if (game.whiteId === game.blackId) return null;
		if (game.whiteId !== userId && game.blackId !== userId) return null;

		if (game.status === 'PENDING') {
			return {
				gameId: game.id,
				status: 'PENDING',
				whiteId: game.whiteId,
				blackId: game.blackId,
			};
		}

		return {
			gameId: game.id,
			status: 'ACTIVE',
			fen: game.fen[game.fen.length - 1],
			moves: game.moves,
			whiteId: game.whiteId,
			blackId: game.blackId,
			whiteName: game.white.username,
			blackName: game.black.username,
			whiteTimeMs: game.whiteTimeMs,
			blackTimeMs: game.blackTimeMs,
			turnStartedAt: game.turnStartedAt,
			activeColor: game.activeColor,
		};
	}
}
