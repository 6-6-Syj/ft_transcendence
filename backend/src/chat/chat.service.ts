import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SendMessageDto } from './dto/send-message.dto';
import { ChatGateway } from '../websockets/chat/chat.gateway';
import { Prisma } from '@prisma/client';
import { getRequestId } from '../common/context/request.context';

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private prisma: PrismaService,
    private chatGateway: ChatGateway,
  ) {}

  async sendMessage(senderId: number, dto: SendMessageDto) {
    this.logger.log(
      `[${getRequestId()}] SendMessage senderId=${senderId} recipientId=${dto.recipientId}`,
    );

    const recipient = await this.prisma.user.findUnique({
      where: { id: dto.recipientId },
      select: { id: true },
    });

    if (!recipient) {
      this.logger.warn(
        `[${getRequestId()}] Recipient not found: ${dto.recipientId}`,
      );
      throw new NotFoundException('Recipient not found');
    }

    await this.throwIfBlocked(senderId, dto.recipientId);

    const message = await this.prisma.message.create({
      data: {
        senderId,
        recipientId: dto.recipientId,
        content: dto.content,
      },
      include: {
        sender: {
          select: { id: true, username: true, avatarUrl: true },
        },
      },
    });

    this.logger.log(`[${getRequestId()}] Message created id=${message.id}`);
    this.chatGateway.emitNewMessage(dto.recipientId, message);

    return message;
  }

  async getConversation(
    userId: number,
    otherUserId: number,
    limit: number = 50,
    offset: number = 0,
  ) {
    this.logger.log(
      `[${getRequestId()}] GetConversation userId=${userId} otherUserId=${otherUserId} limit=${limit} offset=${offset}`,
    );

    const otherUser = await this.prisma.user.findUnique({
      where: { id: otherUserId },
      select: { id: true },
    });

    if (!otherUser) {
      this.logger.warn(
        `[${getRequestId()}] Other user not found: ${otherUserId}`,
      );
      throw new NotFoundException('User not found');
    }

    const where: Prisma.MessageWhereInput = {
      OR: [
        { senderId: userId, recipientId: otherUserId },
        { senderId: otherUserId, recipientId: userId },
      ],
    };

    const [messages, total] = await Promise.all([
      this.prisma.message.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        take: limit,
        skip: offset,
        select: {
          id: true,
          content: true,
          createdAt: true,
          readAt: true,
          senderId: true,
          recipientId: true,
          sender: {
            select: { id: true, username: true, avatarUrl: true },
          },
        },
      }),
      this.prisma.message.count({ where }),
    ]);

    this.logger.log(
      `[${getRequestId()}] Returned ${messages.length}/${total} messages`,
    );

    return { messages, total, limit, offset };
  }

  async getCountUnreadMessage(userId: number) {
    const count = await this.prisma.message.count({
      where: {
        recipientId: userId,
        readAt: null,
      },
    });

    return { unreadCount: count };
  }

  async markAsRead(userId: number, senderId: number) {
    this.logger.log(
      `[${getRequestId()}] MarkAsRead userId=${userId} senderId=${senderId}`,
    );

    const result = await this.prisma.message.updateMany({
      where: {
        senderId,
        recipientId: userId,
        readAt: null,
      },
      data: {
        readAt: new Date(),
      },
    });

    this.logger.log(
      `[${getRequestId()}] Marked ${result.count} messages as read`,
    );

    if (result.count > 0) {
      this.chatGateway.emitMessagesRead(senderId, userId);
    }

    return { markedAsRead: result.count };
  }


  async blockUser(blockerId: number, blockedId: number) {
    this.logger.log(
      `[${getRequestId()}] BlockUser blockerId=${blockerId} blockedId=${blockedId}`,
    );

    if (blockerId === blockedId) {
      throw new ForbiddenException('Cannot block yourself');
    }

    const target = await this.prisma.user.findUnique({
      where: { id: blockedId },
      select: { id: true },
    });

    if (!target) {
      throw new NotFoundException('User not found');
    }

    try {
      await this.prisma.block.create({
        data: { blockerId, blockedId },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ForbiddenException('User is already blocked');
      }
      throw e;
    }

    this.logger.log(
      `[${getRequestId()}] User ${blockerId} blocked ${blockedId}`,
    );
    this.chatGateway.emitBlocked(blockedId, blockerId);

    return { blocked: true };
  }

  async unblockUser(blockerId: number, blockedId: number) {
    this.logger.log(
      `[${getRequestId()}] UnblockUser blockerId=${blockerId} blockedId=${blockedId}`,
    );

    try {
      await this.prisma.block.delete({
        where: {
          blockerId_blockedId: { blockerId, blockedId },
        },
      });

      this.logger.log(
        `[${getRequestId()}] User ${blockerId} unblocked ${blockedId}`,
      );
      this.chatGateway.emitUnblocked(blockedId, blockerId);

      return { unblocked: true };
    } catch (error: any) {
      if (error.code === 'P2025') {
        throw new NotFoundException('Block not found');
      }
      throw error;
    }
  }

  async getBlockStatus(userId: number, otherUserId: number) {
    this.logger.log(
      `[${getRequestId()}] GetBlockStatus userId=${userId} otherUserId=${otherUserId}`,
    );

    const block = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: userId, blockedId: otherUserId },
          { blockerId: otherUserId, blockedId: userId },
        ],
      },
    });

    return {
      isBlocked: !!block,
      blockedByMe: block?.blockerId === userId ? userId : false,
      blockedByThem: block?.blockerId === otherUserId ? otherUserId : false,
    };
  }


  private async throwIfBlocked(userId: number, otherUserId: number) {
    const block = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: userId, blockedId: otherUserId },
          { blockerId: otherUserId, blockedId: userId },
        ],
      },
    });

    if (block) {
      this.logger.warn(
        `[${getRequestId()}] Blocked interaction between ${userId} and ${otherUserId}`,
      );
      throw new ForbiddenException('Cannot interact: users are blocked');
    }
  }
}
