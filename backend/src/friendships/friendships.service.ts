import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AddFriendDto } from './dto/add-friend.dto';
import { getRequestId } from 'src/common/context/request.context';
import { FriendshipGateway } from 'src/websockets/friendship/friendship.gateway';
import { InvitationService } from 'src/websockets/invitation/invitation.service';

@Injectable()
export class FriendshipsService {
  private readonly logger = new Logger(FriendshipsService.name);

  constructor(
    private prisma: PrismaService,
    private friendshipGateway: FriendshipGateway,
    private invitationService: InvitationService,
  ) {}

  async sendFriendRequest(userId: number, dto: AddFriendDto) {
    this.logger.log(
      `[${getRequestId()}] Friend request userId=${userId} -> ${dto.receiverId}`,
    );

    if (userId === dto.receiverId) {
      throw new BadRequestException('Cannot add yourself');
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { id: dto.receiverId },
    });

    if (!targetUser) {
      throw new NotFoundException('Target user not found');
    }

    try {
      const friend1Id = Math.min(userId, dto.receiverId);
      const friend2Id = Math.max(userId, dto.receiverId);

      const friendship = await this.prisma.friendship.create({
        data: {
          friend1Id,
          friend2Id,
          requesterId: userId,
          receiverId: dto.receiverId,
          status: 'pending',
        },
      });

      this.friendshipGateway.emitNewRequest(dto.receiverId, {
        friendshipId: friendship.id,
        requesterId: userId,
      });

      return friendship;
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new BadRequestException(
          'Friend request already sent or you are already friends.',
        );
      }
      throw e;
    }
  }

  async acceptFriendRequest(userId: number, requesterId: number) {
    this.logger.log(
      `[${getRequestId()}] Accept friend request userId=${userId} requesterId=${requesterId}`,
    );

    const friendship = await this.prisma.friendship.findFirst({
      where: {
        requesterId: requesterId,
        receiverId: userId,
        status: 'pending',
      },
    });

    if (!friendship) {
      return { message: 'No pending friend request to accept' };
    }

    const updated = await this.prisma.friendship.updateMany({
      where: { id: friendship.id, status: 'pending' },
      data: {
        status: 'accepted',
      },
    });

    if (updated.count === 0) {
      return { message: 'No pending friend request to accept' };
    }

    this.friendshipGateway.emitRequestAccepted(requesterId, {
      friendshipId: friendship.id,
      acceptedBy: userId,
    });

    return { ...friendship, status: 'accepted' };
  }

  async rejectFriendRequest(userId: number, requesterId: number) {
    this.logger.log(
      `[${getRequestId()}] Reject friend request userId=${userId} requesterId=${requesterId}`,
    );

    const friendship = await this.prisma.friendship.findFirst({
      where: {
        requesterId: requesterId,
        receiverId: userId,
        status: 'pending',
      },
    });

    if (!friendship) {
      // Idempotent: already rejected/gone. Return 200 instead of 404.
      return { message: 'No pending friend request to reject' };
    }

    const friendshipId = friendship.id;

    const deleted = await this.prisma.friendship.deleteMany({
      where: {
        id: friendshipId,
        status: 'pending',
      },
    });

    if (deleted.count === 0) {
      return { message: 'No pending friend request to reject' };
    }

    this.friendshipGateway.emitRequestRejected(requesterId, {
      friendshipId,
      rejectedBy: userId,
    });

    this.logger.log(
      `[${getRequestId()}] Friend request rejected userId=${userId} requesterId=${requesterId}`,
    );
    return { message: 'Friend request rejected' };
  }

  async removeFriend(userId: number, friendId: number) {
    this.logger.log(
      `[${getRequestId()}] Remove friend userId=${userId} friendId=${friendId}`,
    );
    const friendship = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: userId, receiverId: friendId },
          { requesterId: friendId, receiverId: userId },
        ],
      },
    });

    if (!friendship) {
      // Idempotent: relationship already gone. Return 200 instead of 404.
      return 'Friendship already removed';
    }

    const pendingGame = await this.invitationService.getPendingGameByUsers(
      userId,
      friendId,
    );

    await this.prisma.$transaction(async (tx) => {
      if (pendingGame) {
        await this.invitationService.cancelMatch(pendingGame.id, tx);
        this.logger.log(
          `[Friendships] Pending game ${pendingGame.id} cancelled due to friend removal.`,
        );
      }

      await tx.friendship.delete({
        where: { id: friendship.id },
      });
    });

    this.friendshipGateway.emitFriendRemoved(friendId, { removedBy: userId });
    this.friendshipGateway.emitFriendRemoved(userId, { removedBy: friendId });

    const message =
      friendship.status === 'accepted'
        ? 'Friend removed successfully'
        : 'Friend request cancelled successfully';

    this.logger.log(
      `[${getRequestId()}] Friendship removed userId=${userId} friendId=${friendId} status=${friendship.status}`,
    );

    return message;
  }

  async getFriendsList(userId: number) {
    const friendships = await this.prisma.friendship.findMany({
      where: {
        status: 'accepted',
        OR: [{ requesterId: userId }, { receiverId: userId }],
      },
      include: {
        requester: {
          select: { id: true, username: true, avatarUrl: true, status: true },
        },
        receiver: {
          select: { id: true, username: true, avatarUrl: true, status: true },
        },
      },
    });

    return friendships.map((f) => {
      return f.requesterId === userId ? f.receiver : f.requester;
    });
  }

  async getPendingRequests(userId: number) {
    return this.prisma.friendship.findMany({
      where: {
        status: 'pending',
        receiverId: userId,
      },
      select: {
        id: true,
        requester: {
          select: { id: true, username: true, avatarUrl: true, status: true },
        },
      },
    });
  }
}
