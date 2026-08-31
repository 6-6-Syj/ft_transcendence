import { Injectable } from '@nestjs/common';

@Injectable()
export class PresenceService {
  private connectedUsers: Map<number, Set<string>> = new Map();

  addUser(userId: number, socketId: string) {
    if (!this.connectedUsers.has(userId))
      this.connectedUsers.set(userId, new Set());
    this.connectedUsers.get(userId)!.add(socketId);
  }

  removeUser(userId: number, socketId: string): boolean {
    const userSockets = this.connectedUsers.get(userId);
    if (!userSockets) return true;

    userSockets.delete(socketId);

    if (userSockets.size === 0) {
      this.connectedUsers.delete(userId);
      return true;
    }
    return false;
  }

  getSocketIds(userId: number): string[] {
    const userSockets = this.connectedUsers.get(userId);
    return userSockets ? Array.from(userSockets) : [];
  }

  // to know if a user is ready to play
  isOnline(userId: number): boolean {
    return this.connectedUsers.has(userId);
  }
}
