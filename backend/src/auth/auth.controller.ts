import {
  Controller,
  Post,
  Body,
  Res,
  Req,
  UnauthorizedException,
  Get,
  HttpCode,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Response, Request } from 'express';
import { AuthService } from './auth.service';
import type { GoogleProfile } from './strategy/google.strategy';
import { RegisterRequestDTO } from './dto/register-req.dto';
import { LoginRequestDTO } from './dto/login-req.dto';
import { ConfigService } from '@nestjs/config';
import { Public } from '../common/decorators/public-decorator';
import './interfaces/auth-request.interface';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { RequestEmailChangeDto } from './dto/email-change-req.dto';
import { ConfirmEmailChangeDto } from './dto/confirm-email-change.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { Throttle } from '@nestjs/throttler';

@Controller('auth')
export class AuthController {
  private static readonly SESSION_HINT_COOKIE = 'hasSession';

  constructor(
    private authService: AuthService,
    private configService: ConfigService,
  ) {}

  private setSessionCookies(
    res: Response,
    refreshToken: string,
    sameSite: 'strict' | 'lax' = 'strict',
  ) {
    const duration = this.configService.get('JWT_REFRESH_EXPIRATION_IN_DAYS');
    const maxAge = (duration as number) * 24 * 60 * 60 * 1000;
    const secure = this.configService.get<string>('NODE_ENV') === 'production';

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      sameSite,
      secure,
      maxAge,
    });
    res.cookie(AuthController.SESSION_HINT_COOKIE, '1', {
      httpOnly: false,
      sameSite,
      secure,
      maxAge,
    });
  }

  private clearSessionCookies(res: Response) {
    res.clearCookie('refreshToken');
    res.clearCookie(AuthController.SESSION_HINT_COOKIE);
  }

  @Get('me')
  async me(@Req() req: Request) {
    return { user: req.user };
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('register')
  register(@Body() dto: RegisterRequestDTO) {
    return this.authService.register(dto);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('verify-email')
  @HttpCode(200)
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto.token);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('forgot-password')
  @HttpCode(200)
  async requestPasswordReset(@Body() dto: ForgotPasswordDto) {
    return this.authService.requestPasswordReset(dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('reset-password')
  @HttpCode(200)
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto.token, dto.password);
  }

  @Post('email-change')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(200)
  async requestEmailChange(
    @Req() req: any,
    @Body() dto: RequestEmailChangeDto,
  ) {
    return this.authService.requestEmailChange(
      req.user!.id,
      dto.newEmail,
      dto.currentPassword,
    );
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('email-change/confirm')
  @HttpCode(200)
  async confirmEmailChange(@Body() dto: ConfirmEmailChangeDto) {
    return this.authService.confirmEmailChange(dto.token);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginRequestDTO,
    @Res({ passthrough: true })
    res: Response,
  ) {
    const result = await this.authService.login(dto);

    const duration = this.configService.get('JWT_REFRESH_EXPIRATION_IN_DAYS');

    res.cookie('refreshToken', result.refreshToken, {
      httpOnly: true,
      sameSite: 'strict',
      secure: this.configService.get<string>('NODE_ENV') === 'production', // HTTPS only in prod
      maxAge: (duration as number) * 24 * 60 * 60 * 1000,
    });
    this.setSessionCookies(res, result.refreshToken);

    const { refreshToken, ...publicData } = result;

    return publicData;
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies['refreshToken'];

    if (!refreshToken) {
      this.clearSessionCookies(res);
      return { accessToken: null };
    }

    try {
      const tokens = await this.authService.refreshToken(refreshToken);
      const duration = this.configService.get('JWT_REFRESH_EXPIRATION_IN_DAYS');

      res.cookie('refreshToken', tokens.refreshToken, {
        httpOnly: true,
        sameSite: 'strict',
        secure: this.configService.get<string>('NODE_ENV') === 'production',
        maxAge: (duration as number) * 24 * 60 * 60 * 1000,
      });

      /* Update cookies with the new refresh token */
      this.setSessionCookies(res, tokens.refreshToken);
      return { accessToken: tokens.accessToken };
    } catch (error) {
      this.clearSessionCookies(res);
      return { accessToken: null };
    }
  }

  @Public()
  @Get('google')
  @UseGuards(AuthGuard('google'))
  googleAuth() {}

  @Public()
  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  async googleCallback(@Req() req: Request, @Res() res: Response) {
    const googleUser = req.user as unknown as GoogleProfile;
    const user = await this.authService.validateGoogleUser(googleUser);
    const tokens = await this.authService.issueSession(
      user.id,
      user.email || '',
      user.username,
    );

    this.setSessionCookies(res, tokens.refreshToken, 'lax');

    const rawUrl =
      this.configService.getOrThrow<string>('FRONTEND_URL');
    const frontendUrl = rawUrl.startsWith('http') ? rawUrl : `http://${rawUrl}`;
    res.redirect(`${frontendUrl}/?oauth=success`);
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const refreshToken = req.cookies?.refreshToken;

    if (refreshToken) {
      await this.authService.logoutDevice(refreshToken);
    }

    this.clearSessionCookies(res);
    return { message: `See you soon !` };
  }

  @Post('logout-all')
  @HttpCode(200)
  async logoutAll(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!req.user) {
      throw new UnauthorizedException('User not authenticated');
    }

    await this.authService.logoutAll(req.user.id);

    this.clearSessionCookies(res);
    return { message: `Logged out from all devices, ${req.user.username}!` };
  }
}
