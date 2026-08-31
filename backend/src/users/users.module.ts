import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { UsersService } from './users.service';
import { AvatarService } from './avatar/avatar.service';
import { FriendshipsService } from '../friendships/friendships.service';
import { UsersController } from './users.controller';
import { AvatarController } from './avatar/avatar.controller';
import { FriendshipsController } from '../friendships/friendships.controller';
import { WebsocketsModule } from '../websockets/websockets.module';

@Module({
  imports: [PrismaModule, WebsocketsModule],
  controllers: [UsersController, AvatarController, FriendshipsController],
  providers: [UsersService, AvatarService, FriendshipsService],
  exports: [UsersService, FriendshipsService],
})
export class UsersModule {}
