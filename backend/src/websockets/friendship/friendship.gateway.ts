import { Logger } from '@nestjs/common';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

@WebSocketGateway()
export class FriendshipGateway {
  @WebSocketServer()
  server: Server;
  private readonly logger = new Logger(FriendshipGateway.name);

  constructor() {}

  emitNewRequest(
    receiverId: number,
    payload: {
      friendshipId: number;
      requesterId: number;
    },
  ) {
    this.logger.log(`[WS] friend_request:new receiver=${receiverId}`);

    this.server.to(`user_${receiverId}`).emit('friend_request:new', payload);
  }

  emitRequestAccepted(
    requesterId: number,
    payload: {
      friendshipId: number;
      acceptedBy: number;
    },
  ) {
    this.logger.log(`[WS] friend_request:accepted requester=${requesterId}`);

    this.server
      .to(`user_${requesterId}`)
      .emit('friend_request:accepted', payload);
  }

  emitRequestRejected(
    requesterId: number,
    payload: {
      friendshipId: number;
      rejectedBy: number;
    },
  ) {
    this.logger.log(`[WS] friend_request:rejected requester=${requesterId}`);

    this.server
      .to(`user_${requesterId}`)
      .emit('friend_request:rejected', payload);
  }

  emitFriendRemoved(
    friendId: number,
    payload: {
      removedBy: number;
    },
  ) {
    this.logger.log(`[WS] friend:removed user=${friendId}`);

    this.server.to(`user_${friendId}`).emit('friend:removed', payload);
  }
}
