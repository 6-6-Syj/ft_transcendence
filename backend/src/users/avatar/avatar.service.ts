import {
  Injectable,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import path from 'path';
import { createWriteStream } from 'fs';
import { unlink } from 'fs/promises';
import { randomUUID } from 'crypto';
import { getRequestId } from 'src/common/context/request.context';
import { FriendshipGateway } from 'src/websockets/friendship/friendship.gateway';

@Injectable()
export class AvatarService {
  private readonly logger = new Logger(AvatarService.name);

  constructor(
    private prisma: PrismaService,
    private friendshipGateway: FriendshipGateway,
  ) {}

  async getAvatar(userId: number) {
    if (!Number.isInteger(userId)) return null;
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarUrl: true },
    });
  }

  async uploadAvatar(userId: number, file: Express.Multer.File) {
    this.logger.log(`[${getRequestId()}] Avatar upload userId=${userId}`);

    const MIME_TO_EXT: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };

    const { fileTypeFromBuffer } = await import('file-type');
    const detectedType = await fileTypeFromBuffer(file.buffer);

    if (!detectedType || !MIME_TO_EXT[detectedType.mime])
      throw new BadRequestException('Invalid file type. Only JPEG, PNG, and WebP images are allowed.');

    const safeExtension = MIME_TO_EXT[detectedType.mime];

    if (file.mimetype !== detectedType.mime)
      this.logger.warn(`[${getRequestId()}] Mismatch: declared=${file.mimetype}, actual=${detectedType.mime}`);

    const fileName = `avatar_${userId}_${randomUUID()}.${safeExtension}`;
    const filePath = path.join(process.cwd(), 'uploads', fileName);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarUrl: true },
    });
    const oldAvatar = user?.avatarUrl;

    try {
      await new Promise<void>((resolve, reject) => {
        const writeStream = createWriteStream(filePath);
        writeStream.write(file.buffer);
        writeStream.end();
        writeStream.on('finish', resolve);
        writeStream.on('error', reject);
      });

      const updatedUser = await this.prisma.user.update({
        where: { id: userId },
        data: { avatarUrl: fileName },
        select: { id: true, username: true, avatarUrl: true },
      });

      this.friendshipGateway.server.emit('avatar_updated', {
        userId: updatedUser.id,
        avatarUrl: updatedUser.avatarUrl,
      });

      this.logger.log(`[${getRequestId()}] Avatar updated userId=${userId}`);

      if (oldAvatar && oldAvatar !== 'default_avatar.png') {
        const oldAvatarPath = path.join(process.cwd(), 'uploads', oldAvatar);
        unlink(oldAvatarPath).catch((err) =>
          this.logger.warn(
            `[${getRequestId()}] Failed to delete old avatar: ${err.message}`,
          ),
        );
      }

      return updatedUser;
    } catch (error) {
      this.logger.error(`[${getRequestId()}] Avatar upload failed`, error);
      try {
        await unlink(filePath);
      } catch {}
      throw error;
    }
  }
}