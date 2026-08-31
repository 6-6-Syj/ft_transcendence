import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Color } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PresenceService } from './presence.service';
import { UtilsService } from '../utils/utils.service';

export interface SocketUser {
  id: number;
  username: string;
}

export interface ReconnectPayload {
  gameId: number;
  fen: string;
  moves: string[];
  whiteId: number;
  blackId: number;
  whiteTimeMs: number;
  blackTimeMs: number;
  turnStartedAt: Date;
  activeColor: Color;
  inConnectionStage: boolean;
  readyMsLeft: number | null;
}

@Injectable()
export class ConnectionService {
  private readonly logger = new Logger(ConnectionService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private presenceService: PresenceService,
    private utilsService: UtilsService,
  ) {}

  verifyToken(token: unknown): SocketUser | null {
    if (typeof token !== 'string' || !token) return null;

    try {
      const payload = this.jwtService.verify(token, {
        secret: this.configService.get('JWT_SECRET'),
      });
      return { id: payload.sub, username: payload.username };
    } catch {
      return null;
    }
  }

  async registerConnection(userId: number, socketId: string): Promise<void> {
    this.presenceService.addUser(userId, socketId);
    await this.prisma.user.update({
      where: { id: userId },
      data: { status: 'ONLINE' },
    });
  }

  unregisterConnection(userId: number, socketId: string): boolean {
    return this.presenceService.removeUser(userId, socketId);
  }

  async setOffline(userId: number, resetActivity = false): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: resetActivity
        ? { status: 'OFFLINE', activity: 'AVAILABLE' }
        : { status: 'OFFLINE' },
    });
  }

  async isInGame(userId: number): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { activity: true },
    });
    return user?.activity === 'IN_GAME';
  }


  async findReconnectableGame(userId: number): Promise<ReconnectPayload | null> {
    const game = await this.prisma.game.findFirst({
      where: {
        OR: [{ whiteId: userId }, { blackId: userId }],
        result: 'ONGOING',
        status: 'ACTIVE',
      },
    });

    if (!game || game.whiteId === game.blackId) return null;

    this.utilsService.cancelDisconnectTimer(userId);
    this.logger.log(`[WS] Reconnect available userId=${userId} gameId=${game.id}`);

    return {
      gameId: game.id,
      fen: game.fen[game.fen.length - 1],
      moves: game.moves,
      whiteId: game.whiteId,
      blackId: game.blackId,
      whiteTimeMs: game.whiteTimeMs,
      blackTimeMs: game.blackTimeMs,
      turnStartedAt: game.turnStartedAt,
      activeColor: game.activeColor,
      inConnectionStage: this.utilsService.isInReadyStage(game.id),
      readyMsLeft: this.utilsService.readyMsLeft(game.id),
    };
  }
}
