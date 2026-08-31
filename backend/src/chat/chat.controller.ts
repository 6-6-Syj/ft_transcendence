import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  HttpCode,
  HttpStatus,
  ParseIntPipe,
} from '@nestjs/common';
import { ChatService } from './chat.service';
import { SendMessageDto } from './dto/send-message.dto';

@Controller('chat')
export class ChatController {
  constructor(private chatService: ChatService) {}

  @Post('send')
  @HttpCode(HttpStatus.OK)
  async sendMessage(@Req() req: any, @Body() dto: SendMessageDto) {
    return this.chatService.sendMessage(req.user.id, dto);
  }

  @Get('conversation/:recipientId')
  async getConversation(
    @Req() req: any,
    @Param('recipientId', ParseIntPipe) recipientId: number,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.chatService.getConversation(
      req.user.id,
      recipientId,
      limit ? parseInt(limit, 10) : 50,
      offset ? parseInt(offset, 10) : 0,
    );
  }

  @Patch('read/:senderId')
  @HttpCode(HttpStatus.OK)
  async markAsRead(
    @Req() req: any,
    @Param('senderId', ParseIntPipe) senderId: number,
  ) {
    return this.chatService.markAsRead(req.user.id, senderId);
  }

  @Post('block/:blockedId')
  @HttpCode(HttpStatus.OK)
  async blockUser(
    @Req() req: any,
    @Param('blockedId', ParseIntPipe) blockedId: number,
  ) {
    return this.chatService.blockUser(req.user.id, blockedId);
  }

  @Get('block/status/:userId')
  async getBlockStatus(
    @Req() req: any,
    @Param('userId', ParseIntPipe) userId: number,
  ) {
    return this.chatService.getBlockStatus(req.user.id, userId);
  }

  @Delete('block/:blockedId')
  @HttpCode(HttpStatus.OK)
  async unblockUser(
    @Req() req: any,
    @Param('blockedId', ParseIntPipe) blockedId: number,
  ) {
    return this.chatService.unblockUser(req.user.id, blockedId);
  }
}