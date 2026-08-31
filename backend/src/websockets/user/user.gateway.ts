import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';
import { PresenceService } from '../connection/presence.service';
import { PrismaService } from '../../prisma/prisma.service';

@WebSocketGateway()
export class UserGateway {
  @WebSocketServer() server: Server;

  constructor(
    private presenceService: PresenceService,
    private prisma: PrismaService,
  ) {}

  async emitUsernameChanged(userId: number, username: string) {
    for (const socketId of this.presenceService.getSocketIds(userId)) {
      const socket = this.server.sockets.sockets.get(socketId);
      if (socket) socket.data.user.username = username;
    }

    const payload = { userId, username };
    this.server.to(`user_${userId}`).emit('user_username_changed', payload);

    const friendships = await this.prisma.friendship.findMany({
      where: {
        status: 'accepted',
        OR: [{ requesterId: userId }, { receiverId: userId }],
      },
      select: { requesterId: true, receiverId: true },
    });

    for (const f of friendships) {
      const friendId = f.requesterId === userId ? f.receiverId : f.requesterId;
      this.server.to(`user_${friendId}`).emit('user_username_changed', payload);
    }
  }
}
