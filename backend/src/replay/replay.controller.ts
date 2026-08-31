import {
  Controller,
  Get,
  Req,
  Param,
  UnauthorizedException,
} from '@nestjs/common';
import { ReplayService } from './replay.service';

@Controller('replay')
export class ReplayController {
  constructor(private replayService: ReplayService) {}

  @Get('/:gameId')
  async getReplay(@Req() req: any, @Param('gameId') gameId: string) {
    if (!req.user) throw new UnauthorizedException('User not authenticated');
    return this.replayService.getReplayData(Number(gameId));
  }
}
