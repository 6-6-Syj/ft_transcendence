import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { getRequestId } from '../common/context/request.context';
import { UserGateway } from '../websockets/user/user.gateway';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private prisma: PrismaService,
    private userGateway: UserGateway,
  ) {}

  async getMyProfile(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        pendingEmail: true,
        passwordHash: true,
        username: true,
        avatarUrl: true,
        status: true,
        createdAt: true,
        // Games played, for the profile's match history + replay entry point.
        gamesAsWhite: {
          select: {
            id: true,
            result: true,
            createdAt: true,
            moves: true,
            blackId: true,
            black: { select: { username: true } },
          },
        },
        gamesAsBlack: {
          select: {
            id: true,
            result: true,
            createdAt: true,
            moves: true,
            whiteId: true,
            white: { select: { username: true } },
          },
        },
      },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const { passwordHash, ...profile } = user;
    return { ...profile, hasPassword: !!passwordHash };
  }

  async getUserByName(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        avatarUrl: true,
        status: true,
        createdAt: true,
        gamesAsWhite: {
          select: {
            id: true,
            result: true,
            createdAt: true,
            moves: true,
            blackId: true,
            black: { select: { username: true } },
          },
        },
        gamesAsBlack: {
          select: {
            id: true,
            result: true,
            createdAt: true,
            moves: true,
            whiteId: true,
            white: { select: { username: true } },
          },
        },
      },
    });

    return { user };
  }

  async getUsersByNames(username: string, userId: number) {
    return await this.prisma.user.findMany({
      where: {
        username: {
          contains: username,
          mode: 'insensitive',
        },

        id: { not: userId },
        AND: [
          {
            friend1: {
              none: { friend2Id: userId, status: 'accepted' },
            },
          },
          {
            friend2: {
              none: { friend1Id: userId, status: 'accepted' },
            },
          },
        ],
      },

      select: {
        id: true,
        username: true,
        avatarUrl: true,
        status: true,
      },

      take: 10,
    });
  }

  async updateProfile(userId: number, dto: UpdateUserDto) {
    this.logger.log(`[${getRequestId()}] Update profile userId=${userId}`);

    try {
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: { username: dto.username },
        select: {
          id: true,
          username: true,
          email: true,
          avatarUrl: true,
          status: true,
        },
      });

      if (dto.username) {
        await this.userGateway.emitUsernameChanged(userId, updated.username);
      }

      return updated;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('Username or email already in use');
      }
      throw e;
    }
  }
}
