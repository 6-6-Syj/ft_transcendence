import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Req,
  Body,
  Param,
  UnauthorizedException,
} from '@nestjs/common';
import { FriendshipsService } from './friendships.service';
import { AddFriendDto } from './dto/add-friend.dto';

@Controller('friends')
export class FriendshipsController {
  constructor(private friendshipsService: FriendshipsService) {}

  @Get('list')
  async getFriends(@Req() req: any) {
    if (!req.user) throw new UnauthorizedException('User not authenticated');
    return this.friendshipsService.getFriendsList(req.user.id);
  }

  @Get('/pending')
  async getPending(@Req() req: any) {
    if (!req.user) throw new UnauthorizedException('User not authenticated');
    return this.friendshipsService.getPendingRequests(req.user.id);
  }

  @Post('/request')
  async requestFriend(@Req() req: any, @Body() dto: AddFriendDto) {
    if (!req.user) throw new UnauthorizedException('User not authenticated');
    return this.friendshipsService.sendFriendRequest(req.user.id, dto);
  }

  @Patch('/accept/:requesterId')
  async acceptFriend(
    @Req() req: any,
    @Param('requesterId') requesterId: string,
  ) {
    if (!req.user) throw new UnauthorizedException('User not authenticated');
    return this.friendshipsService.acceptFriendRequest(
      req.user.id,
      Number(requesterId),
    );
  }

  @Delete('/reject/:requesterId')
  async rejectFriend(
    @Req() req: any,
    @Param('requesterId') requesterId: string,
  ) {
    if (!req.user) throw new UnauthorizedException('User not authenticated');
    return this.friendshipsService.rejectFriendRequest(
      req.user.id,
      Number(requesterId),
    );
  }

  @Delete('/:friendId')
  async removeFriend(@Req() req: any, @Param('friendId') friendId: string) {
    if (!req.user) throw new UnauthorizedException('User not authenticated');
    return this.friendshipsService.removeFriend(req.user.id, Number(friendId));
  }
}