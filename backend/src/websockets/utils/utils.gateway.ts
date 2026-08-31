import {
	WebSocketGateway,
	WebSocketServer,
	SubscribeMessage,
	ConnectedSocket,
	MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { UtilsService } from './utils.service';

@WebSocketGateway()
export class UtilsGateway {
	@WebSocketServer()
	server: Server;

	constructor(private utilsService: UtilsService) {}

	@SubscribeMessage('game.sync')
	async handleGameSync(
		@ConnectedSocket() client: Socket,
		@MessageBody() data: { gameId: number | string },
	) {
		const gameId =
			typeof data.gameId === 'string' ? parseInt(data.gameId, 10) : data.gameId;
		const userId = Number(client.data.user.id);
		const state = await this.utilsService.getReconnectState(gameId, userId);
		if (!state) {
			const closed = await this.utilsService.getClosedGameInfo(gameId, userId);
			if (!closed) return;
			if (closed.status === 'gone') {
				client.emit('game_cancelled', { reason: 'game_gone' });
			} else {
				client.emit('game_over', {
					reason: closed.isDraw ? 'draw' : 'game_finished',
					winnerId: closed.winnerId,
					whiteId: closed.whiteId,
				});
			}
			return;
		}
		this.utilsService.cancelDisconnectTimer(userId);
		const roomId = `game_${gameId}`;
		client.join(roomId);
		client.emit('game_reconnected', {
			...state,
			inConnectionStage: this.utilsService.isInReadyStage(gameId),
			readyMsLeft: this.utilsService.readyMsLeft(gameId),
		});
		client.broadcast.to(roomId).emit('opponent_reconnected', { userId });
	}

	@SubscribeMessage('game.ready')
	handleGameReady(
		@ConnectedSocket() client: Socket,
		@MessageBody() data: { gameId: number | string },
	) {
		const gameId =
			typeof data.gameId === 'string' ? parseInt(data.gameId, 10) : data.gameId;
		const userId = Number(client.data.user.id);

		if (this.utilsService.markReady(gameId, userId) === 'both') {
			this.server.to(`game_${gameId}`).emit('game_ready');
		}
	}
}
