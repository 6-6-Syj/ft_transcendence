import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  ConnectedSocket,
  MessageBody
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';


@WebSocketGateway()
export class ChatGateway {
  @WebSocketServer() server: Server;

  constructor() { }

  emitNewMessage(recipientId: number, message: any) {
    this.server.to(`user_${recipientId}`).emit('new_message', message);
  }

  emitMessagesRead(senderId: number, readerId: number) {
    this.server.to(`user_${senderId}`).emit('messages_read', {
      readerId,
      readAt: new Date().toISOString(),
    });
  }

  emitBlocked(blockedId: number, blockerId: number) {
    this.server.to(`user_${blockedId}`).emit('user_blocked', {
      blockedBy: blockerId,
    });
  }

  emitUnblocked(unblockedId: number, unblockerId: number) {
    this.server.to(`user_${unblockedId}`).emit('user_unblocked', {
      unblockedBy: unblockerId,
    });
  }

  @SubscribeMessage("typing")
  handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { recipientId: number },
  ) {
    const senderId = client.data?.user?.id;
    if (!senderId || !body?.recipientId || senderId === body.recipientId) return;
    this.server
      .to(`user_${body.recipientId}`)
      .emit('user_typing', { userId: senderId });
  }

  @SubscribeMessage("stop_typing")
  handleStopTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { recipientId: number },
  ) {
    const senderId = client.data?.user?.id;
    if (!senderId || !body?.recipientId || senderId === body.recipientId) return;
    this.server
      .to(`user_${body.recipientId}`)
      .emit('user_stop_typing', { userId: senderId });
  }
}