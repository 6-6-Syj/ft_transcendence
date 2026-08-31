import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { PresenceService } from '../connection/presence.service';
import { InvitationService } from './invitation.service';
import { UtilsService } from '../utils/utils.service';
import { PrismaService } from 'src/prisma/prisma.service';

@WebSocketGateway()
export class InvitationGateway {
  @WebSocketServer()
  server: Server;
  private readonly logger = new Logger(InvitationGateway.name);

  constructor(
    private presenceService: PresenceService,
    private invitationService: InvitationService,
    private utilsService: UtilsService,
    private prisma: PrismaService,
  ) {}

  @SubscribeMessage('invite_game')
  async handleInvite(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      opponentId: number;
      initialTimeSecs: number;
      incrementMs: number;
    },
  ) {
    const requesterId = Number(client.data.user.id);
    const opponentId = Number(payload.opponentId);

    if (!requesterId || !opponentId) {
      this.logger.warn(`[WS] Invite failed: Invalid IDs`);
      return client.emit('socket_error', 'Authentication error or invalid opponent');
    }

    const requesterActivity = await this.invitationService.getUserActivity(requesterId);
    if (requesterActivity === 'IN_GAME') {
      return client.emit('socket_error', "You cannot send invitations while you're playing a game");
    }

    const initialTimeSecs = Number(payload.initialTimeSecs);
    const incrementMs = Number(payload.incrementMs);

    if (
      !Number.isInteger(initialTimeSecs) ||
      initialTimeSecs < 60 ||
      initialTimeSecs > 3600 ||
      !Number.isInteger(incrementMs) ||
      incrementMs < 0 ||
      incrementMs > 60000
    ) {
      this.logger.warn(`[WS] Invite failed: invalid time control`);
      return client.emit('socket_error', 'Invalid time control');
    }

    const opponentSocketIds = this.presenceService.getSocketIds(opponentId);

    if (opponentSocketIds.length === 0) {
      this.logger.warn(`[WS] Invite failed: User ${opponentId} is offline`);
      return client.emit('socket_error', 'This user is offline');
    }

    const areFriends = await this.invitationService.areStillFriends(requesterId, opponentId);
    if (!areFriends) {
      return client.emit('socket_error', 'You are no longer friends with this user.');
    }

    const areBlocked = await this.invitationService.areBlocked(requesterId, opponentId);
    if (areBlocked) {
      return client.emit('socket_error', 'You cannot invite this user.');
    }

    const existingPending = await this.invitationService.getPendingGameByUsers(requesterId, opponentId);
    if (existingPending) {
      return client.emit('socket_error', 'You already have a pending invitation with this player');
    }

    const game = await this.invitationService.createPendingMatch(
      requesterId,
      opponentId,
      initialTimeSecs,
      incrementMs,
    );

    this.server.to(opponentSocketIds).emit('game_invitation', {
      gameId: game.id,
      fromUserId: requesterId,
      fromUsername: client.data.user.username,
      initialTimeSecs: game.initialTimeSecs,
      incrementMs: game.incrementMs,
    });

    client.emit('game_invitation:sent', {
      gameId: game.id,
      fromUserId: game.whiteId,
      fromUsername: client.data.user.username,
    });
  }

  @SubscribeMessage('cancel_invitation')
  async handleCancelInvitation(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameId: number },
  ) {
    const requesterId = Number(client.data.user.id);
    const gameId = payload?.gameId;

    if (!requesterId || !gameId) {
      return client.emit('socket_error', 'Invalid payload');
    }

    try {
      const game = await this.invitationService.getGameById(gameId);

      if (!game || game.status !== 'PENDING') {
        return client.emit('socket_error', 'Invitation is no longer available');
      }
      if (game.whiteId !== requesterId) {
        return client.emit('socket_error', 'Only the sender can cancel the invitation');
      }

      const deleted = await this.invitationService.cancelMatch(gameId);

      if (!deleted) {
        return client.emit('socket_error', 'Invitation was already handled');
      }

      const receiverId = game.blackId;
      const receiverSocketIds = this.presenceService.getSocketIds(receiverId);

      if (receiverSocketIds.length > 0) {
        this.server.to(receiverSocketIds).emit('invitation_cancelled', {
          gameId: gameId,
          byUserId: requesterId,
        });
      }

      this.logger.log(`[WS] User ${requesterId} cancelled invitation to ${receiverId}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`[WS] Error cancelling invitation ${gameId}: ${message}`);
      client.emit('socket_error', message);
    }
  }

  @SubscribeMessage('accept_game')
  async handleAccept(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameId: number },
  ) {
    const accepterId = Number(client.data.user.id);
    const gameId = payload?.gameId;

    if (!accepterId || !gameId) {
      this.logger.warn(`[WS] Accept failed: Invalid payload received`);
      return client.emit('socket_error', 'Invalid payload: missing gameId');
    }

    try {
      const game = await this.invitationService.getGameById(gameId);
      if (!game || game.status !== 'PENDING') {
        return client.emit('socket_error', 'Game is no longer available');
      }
      if (game.blackId !== accepterId) {
        return client.emit('socket_error', 'You are not invited to this game');
      }

      const requesterId = game.whiteId;
      const requesterSocketIds = this.presenceService.getSocketIds(requesterId);

      if (requesterSocketIds.length === 0) {
        await this.invitationService.cancelMatch(gameId);
        return client.emit('socket_error', 'Player who sent you invitation is now offline');
      }

      const areBlocked = await this.invitationService.areBlocked(requesterId, accepterId);
      if (areBlocked) {
        await this.invitationService.cancelMatch(gameId);
        return client.emit('socket_error', 'You cannot play against this user');
      }

      const updatedGame = await this.invitationService.acceptPendingMatch(gameId, accepterId);

      const roomId = `game_${updatedGame.id}`;
      client.join(roomId);

      let joinedTabsCount = 0;
      requesterSocketIds.forEach((socketId) => {
        const requesterSocket = this.server.sockets.sockets.get(socketId);
        if (requesterSocket) {
          requesterSocket.join(roomId);
          joinedTabsCount++;
        }
      });

      if (joinedTabsCount === 0) {
        client.leave(roomId);
        this.logger.warn(`[WS] Accept failed: User ${requesterId} crashed right before joining room`);
        return client.emit('socket_error', 'Opponent disconnected during room creation');
      }

      const startPayload = {
        gameId: updatedGame.id,
        whiteId: updatedGame.whiteId,
        blackId: updatedGame.blackId,
        whiteTimeMs: updatedGame.whiteTimeMs,
        blackTimeMs: updatedGame.blackTimeMs,
        turnStartedAt: updatedGame.turnStartedAt,
        activeColor: updatedGame.activeColor,
        moveCount: updatedGame.moves.length,
      };

      this.utilsService.openReadyStage(
        updatedGame.id,
        [updatedGame.whiteId, updatedGame.blackId],
        () => {
          void this.invitationService.cancelMatch(updatedGame.id).then(() => {
            this.server.to(roomId).emit('game_cancelled', { reason: 'ready_timeout' });
            this.server.in(roomId).socketsLeave(roomId);
          });
        },
      );

      this.server.to(roomId).emit('game_start', startPayload);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`[WS] Error accepting game ${gameId}: ${message}`);
      client.emit('socket_error', message);
    }
  }

  @SubscribeMessage('decline_game')
  async handleDecline(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { gameId: number },
  ) {
    const declinerId = Number(client.data.user.id);
    const gameId = payload.gameId;

    try {
      const game = await this.invitationService.getGameById(gameId);

      if (!game || game.status !== 'PENDING') {
        return;
      }
      if (game.whiteId !== declinerId && game.blackId !== declinerId) {
        return client.emit('socket_error', 'You are not part of this invitation');
      }

      await this.invitationService.cancelMatch(gameId);

      const requesterId = game.whiteId === declinerId ? game.blackId : game.whiteId;
      const requesterSocketIds = this.presenceService.getSocketIds(requesterId);

      this.logger.log(`[WS] User ${declinerId} declined invitation from ${requesterId}`);

      if (requesterSocketIds.length > 0) {
        this.server.to(requesterSocketIds).emit('invitation_declined', {
          gameId: gameId,
          byUserId: declinerId,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`[WS] Error declining game ${gameId}: ${message}`);
    }
  }

  @SubscribeMessage('game_recover')
  async handleGameRecover(@ConnectedSocket() client: Socket) {
    const userId = Number(client.data.user.id);
    const games = await this.invitationService.getUserGames(userId);

    for (const game of games) {
      if (game.status === 'PENDING') {
        if (game.whiteId === userId) {
          client.emit('invitation_pending', {
            gameId: game.id,
            opponentId: game.blackId,
          });
        } else {
          const senderUsername = await this.invitationService.getUsernameById(game.whiteId);
          
          client.emit('game_invitation', {
            gameId: game.id,
            fromUserId: game.whiteId,
            fromUsername: senderUsername,
            initialTimeSecs: game.initialTimeSecs,
            incrementMs: game.incrementMs,
          });
        }
      } else if (game.status === 'ACTIVE') {
        const state = await this.utilsService.getReconnectState(game.id, userId);
        if (state) {
          client.join(`game_${game.id}`);
          client.emit('game_reconnected', state);
        }
      }
    }
  }
}
