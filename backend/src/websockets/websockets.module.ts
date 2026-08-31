import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConnectionGateway } from './connection/connection.gateway';
import { PrismaModule } from '../prisma/prisma.module';
import { PresenceService } from './connection/presence.service';
import { ConnectionService } from './connection/connection.service';
import { GameGateway } from './game/game.gateway';
import { GameService } from './game/game.service';
import { FriendshipGateway } from './friendship/friendship.gateway';
import { InvitationGateway } from './invitation/invitation.gateway';
import { InvitationService } from './invitation/invitation.service';
import { UtilsGateway } from './utils/utils.gateway';
import { UtilsService } from './utils/utils.service';
import { BotGateway } from './bot/bot.gateway';
import { BotService } from './bot/bot.service';
import { UserGateway } from './user/user.gateway';

@Module({
  imports: [PrismaModule, JwtModule.register({})],
  providers: [
    ConnectionGateway,
    ConnectionService,
    PresenceService,
    GameGateway,
    GameService,
    FriendshipGateway,
    InvitationGateway,
    InvitationService,
    UtilsGateway,
    UtilsService,
    BotGateway,
    BotService,
    UserGateway,
  ],
  exports: [
    PresenceService,
    GameService,
    InvitationService,
    UtilsService,
    BotService,
    FriendshipGateway,
    UserGateway,
  ],
})
export class WebsocketsModule {}
