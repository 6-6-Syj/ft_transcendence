import {
  Controller,
  Get,
  Post,
  Req,
  UseInterceptors,
  UploadedFile,
  Param,
  Res,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AvatarService } from './avatar.service';
import { Public } from '../../common/decorators/public-decorator';
import { join } from 'path';
import type { Response } from 'express';
import { existsSync } from 'fs';

@Controller('users')
export class AvatarController {
  constructor(private avatarService: AvatarService) {}

  @Public()
  @Get(':id/avatar')
  async getAvatar(@Param('id') id: string, @Res() res: Response) {
    const DEFAULT_AVATAR = 'default_avatar.png';
    const user = await this.avatarService.getAvatar(Number(id));

    let avatarFile = user?.avatarUrl || DEFAULT_AVATAR;
    let filePath = join(process.cwd(), 'uploads', avatarFile);
    if (!existsSync(filePath)) {
      avatarFile = DEFAULT_AVATAR;
      filePath = join(process.cwd(), 'uploads', DEFAULT_AVATAR);
    }

    const EXT_TO_MIME: Record<string, string> = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
    };

    const ext = avatarFile.split('.').pop()?.toLowerCase() || 'jpg';
    const contentType = EXT_TO_MIME[ext] || 'image/jpeg';

    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Content-Type': contentType,
    });

    res.sendFile(filePath);
  }

  @Post('avatar')
  @UseInterceptors(
    FileInterceptor('avatar', {
      limits: { fileSize: 1 * 1024 * 1024 }, // 1Mo
    }),
  )
  async uploadAvatar(
    @Req() req: any,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!req.user) throw new UnauthorizedException('User not authenticated');
    if (!file) throw new BadRequestException('No file provided');
    return this.avatarService.uploadAvatar(req.user.id, file);
  }
}
