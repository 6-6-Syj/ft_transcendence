import {
  Controller,
  Get,
  Req,
  Query,
  Param,
  Patch,
  Body,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';

@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Get('me')
  getMyProfile(@Req() req: any) {
    return this.usersService.getMyProfile(req.user.id);
  }

  @Get('search')
  searchUsers(@Query('username') username: string, @Req() req: any) {
    if (!username?.trim()) return [];
    return this.usersService.getUsersByNames(username, req.user.id);
  }

  @Get(':username')
  getUserByUsername(@Param('username') username: string) {
    return this.usersService.getUserByName(username);
  }

  @Patch('me')
  updateMyProfile(@Req() req: any, @Body() dto: UpdateUserDto) {
    return this.usersService.updateProfile(req.user.id, dto);
  }
}