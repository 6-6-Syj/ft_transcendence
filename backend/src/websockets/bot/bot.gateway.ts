import {
  WebSocketGateway,
  SubscribeMessage,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Socket } from 'socket.io';
import { BotService } from './bot.service';

@WebSocketGateway()
export class BotGateway {
  private readonly logger = new Logger(BotGateway.name);

  constructor(
    private botService: BotService
  ) {}

	@SubscribeMessage('game.create')
	async handleCreateBotGame(@ConnectedSocket() client: Socket) {
		try {
			const userId = Number(client.data.user.id);
			const game = await this.botService.createBotGame(userId);
			client.join(`game_${game.id}`);
			client.emit('game_created', { gameId: game.id, fen: game.fen[0] });
		} catch (error) {
			this.logger.error(
				`[WS] Failed to create bot game for userId=${client.data?.user?.id}`,
				error instanceof Error ? error.stack : String(error),
			);
			client.emit(
				'socket_error',
				error instanceof Error ? error.message : String(error),
			);
		}
	}

	@SubscribeMessage('game.end')
	async handleEndBotGame(
		@ConnectedSocket() client: Socket,
		@MessageBody() data: { gameId: number | string },
	) {
		const gameId =
			typeof data.gameId === 'string' ? parseInt(data.gameId, 10) : data.gameId;
		await this.botService.deleteBotGame(gameId, Number(client.data.user.id));
		client.leave(`game_${gameId}`);
	}
}
