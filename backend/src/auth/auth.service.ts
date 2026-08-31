import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  NotFoundException,
  Logger,
  InternalServerErrorException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { RegisterRequestDTO } from './dto/register-req.dto';
import { LoginRequestDTO } from './dto/login-req.dto';
import { LoginResponseDTO } from './dto/login-res.dto';
import * as bcrypt from 'bcryptjs';
import { MailService } from '../mail/mail.service';
import * as crypto from 'crypto';
import { getRequestId } from '../common/context/request.context';
import { Prisma } from '@prisma/client';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private mailService: MailService,
  ) {}

  private hashToken(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  async register(dto: RegisterRequestDTO) {
    const hashedPassword = await bcrypt.hash(dto.password, 12);

    const verifyToken = crypto.randomBytes(32).toString('hex');
    const hashedVerifyToken = this.hashToken(verifyToken);

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const existingUser = await tx.user.findUnique({
          where: { email: dto.email },
          select: { id: true, emailVerified: true },
        });

        if (existingUser && !existingUser.emailVerified) {
          this.logger.log(
            `[${getRequestId()}] Replacing unverified account for email=${dto.email}`,
          );
          await tx.user.delete({ where: { id: existingUser.id } });
        }

        const newUser = await tx.user.create({
          data: {
            username: dto.username,
            email: dto.email,
            passwordHash: hashedPassword,
          },
        });

        await tx.verificationToken.create({
          data: {
            tokenHash: hashedVerifyToken,
            type: 'ACCOUNT_VALIDATION',
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
            userId: newUser.id,
          },
        });

        return newUser;
      });

      try {
        await this.mailService.sendVerificationEmail(user.email!, verifyToken);
      } catch (mailError) {
        this.logger.error(`...`, mailError);
        await this.prisma.user.delete({ where: { id: user.id } });
        throw new InternalServerErrorException(
          'Failed to send verification email...',
        );
      }

      const { passwordHash, ...safeUser } = user;

      return {
        message: `Welcome, ${user.username}! Please check your email to verify your account.`,
        user: safeUser,
      };
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('Username or email already taken');
      }
      throw e;
    }
  }

  async verifyEmail(token: string) {
    const tokenHash = this.hashToken(token);

    const tokenRecord = await this.prisma.verificationToken.findFirst({
      where: {
        tokenHash: tokenHash,
        type: 'ACCOUNT_VALIDATION',
        expiresAt: { gt: new Date() },
      },
    });

    if (!tokenRecord) {
      throw new BadRequestException('Invalid or expired verification token.');
    }

    await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.verificationToken.deleteMany({
        where: { id: tokenRecord.id },
      });

      if (deleted.count === 0) {
        throw new BadRequestException('Invalid or expired verification token.');
      }

      await tx.user.update({
        where: { id: tokenRecord.userId },
        data: { emailVerified: true },
      });
    });

    this.logger.log(
      `[${getRequestId()}] Email verified successfully userId=${tokenRecord.userId}`,
    );

    return { message: 'Email successfully verified! You can now log in.' };
  }

  async login(dto: LoginRequestDTO): Promise<LoginResponseDTO> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    /* Check if user exists and has a password (Google users do not) */
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid ids');
    }

    if (!user.emailVerified) {
      throw new UnauthorizedException('Please verify your email first');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid ids');
    }

    const tokens = await this.generateTokens(
      user.id,
      user.email || '',
      user.username,
    );

    await this.saveRefreshToken(user.id, tokens.refreshToken);

    this.logger.log(`[${getRequestId()}] Login successful userId=${user.id}`);

    return {
      id: user.id,
      username: user.username,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      message: `Welcome back, ${user.username}!`,
    };
  }

  async requestPasswordReset(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user?.passwordHash) {
      throw new UnauthorizedException(
        'Password reset is not available for OAuth accounts.',
      );
    }

    if (user && user.email) {
      await this.prisma.verificationToken.deleteMany({
        where: { userId: user.id, type: 'PASSWORD_RESET' },
      });

      const resetToken = crypto.randomBytes(32).toString('hex');

      const hashedResetToken = this.hashToken(resetToken);

      await this.prisma.verificationToken.create({
        data: {
          tokenHash: hashedResetToken,
          type: 'PASSWORD_RESET',
          expiresAt: new Date(Date.now() + 3600000),
          userId: user.id,
        },
      });

      await this.mailService.sendPasswordResetEmail(user.email, resetToken);

      this.logger.log(
        `[${getRequestId()}] Password reset requested for userId=${user.id}`,
      );
    }

    return {
      message:
        'If an account with this email exists, a reset link has been sent.',
    };
  }

  async resetPassword(token: string, newPassword: string) {
    const tokenHash = this.hashToken(token);

    const tokenRecord = await this.prisma.verificationToken.findFirst({
      where: {
        tokenHash: tokenHash,
        type: 'PASSWORD_RESET',
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });

    if (!tokenRecord) {
      throw new BadRequestException('Invalid or expired reset token.');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);

    try {
      await this.prisma.$transaction([
        this.prisma.user.update({
          where: { id: tokenRecord.userId },
          data: { passwordHash: hashedPassword },
        }),
        this.prisma.verificationToken.delete({
          where: { id: tokenRecord.id },
        }),
        this.prisma.refreshToken.deleteMany({
          where: { userId: tokenRecord.userId },
        }),
      ]);
    } catch (error) {
      this.logger.error(
        `[${getRequestId()}] Transaction failed during password reset userId=${tokenRecord.userId}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw new InternalServerErrorException('Password reset failed');
    }

    this.logger.log(
      `[${getRequestId()}] Password reset successful userId=${tokenRecord.userId}`,
    );

    return {
      message: 'Password has been successfully reset. Please log in.',
    };
  }

  async requestEmailChange(
    userId: number,
    newEmail: string,
    currentPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.passwordHash) {
      throw new BadRequestException(
        'Email change is not available for OAuth accounts.',
      );
    }

    const isPasswordValid = await bcrypt.compare(
      currentPassword,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid password');
    }

    const email = newEmail.trim().toLowerCase();

    if (email === user.email?.toLowerCase()) {
      throw new BadRequestException('This is already your email address.');
    }

    const taken = await this.prisma.user.findUnique({ where: { email } });

    if (taken) {
      throw new ConflictException('Email already in use');
    }

    const changeToken = crypto.randomBytes(32).toString('hex');
    const hashedChangeToken = this.hashToken(changeToken);

    await this.prisma.$transaction([
      this.prisma.verificationToken.deleteMany({
        where: { userId: user.id, type: 'EMAIL_CHANGE' },
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: { pendingEmail: email },
      }),
      this.prisma.verificationToken.create({
        data: {
          tokenHash: hashedChangeToken,
          type: 'EMAIL_CHANGE',
          expiresAt: new Date(Date.now() + 3600000),
          userId: user.id,
        },
      }),
    ]);

    await this.mailService.sendEmailChangeConfirmation(email, changeToken);

    this.logger.log(
      `[${getRequestId()}] Email change requested userId=${user.id}`,
    );

    return {
      message:
        'A confirmation link has been sent to your new address. The change takes effect once you click it.',
    };
  }

  async confirmEmailChange(token: string) {
    const tokenHash = this.hashToken(token);

    const tokenRecord = await this.prisma.verificationToken.findFirst({
      where: {
        tokenHash: tokenHash,
        type: 'EMAIL_CHANGE',
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });

    if (!tokenRecord) {
      throw new BadRequestException('Invalid or expired token.');
    }

    const pendingEmail = tokenRecord.user.pendingEmail;

    if (!pendingEmail) {
      throw new BadRequestException('No pending email change.');
    }

    try {
      await this.prisma.$transaction([
        this.prisma.user.update({
          where: { id: tokenRecord.userId },
          data: {
            email: pendingEmail,
            pendingEmail: null,
            emailVerified: true,
          },
        }),
        this.prisma.verificationToken.deleteMany({
          where: { userId: tokenRecord.userId, type: 'EMAIL_CHANGE' },
        }),
        this.prisma.refreshToken.deleteMany({
          where: { userId: tokenRecord.userId },
        }),
      ]);
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('Email already in use');
      }
      this.logger.error(
        `[${getRequestId()}] Transaction failed during email change userId=${tokenRecord.userId}`,
        e instanceof Error ? e.stack : String(e),
      );
      throw new InternalServerErrorException('Email change failed');
    }

    this.logger.log(
      `[${getRequestId()}] Email changed successfully userId=${tokenRecord.userId}`,
    );

    return {
      message: 'Your email has been updated. Please log in again.',
    };
  }

  async refreshToken(
    refreshToken: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    try {
      const payload = await this.jwtService.verifyAsync(refreshToken, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      });

      const tokenHash = this.hashToken(refreshToken);

      const matchedToken = await this.prisma.refreshToken.findFirst({
        where: {
          tokenHash: tokenHash,
          userId: payload.sub,
        },
      });

      if (!matchedToken) {
        await this.prisma.refreshToken.deleteMany({
          where: { userId: payload.sub },
        });
        throw new UnauthorizedException('Reused or invalid refresh token');
      }

      await this.prisma.refreshToken.delete({
        where: { id: matchedToken.id },
      });

      await this.prisma.refreshToken.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
      });

      if (!user) throw new UnauthorizedException('User not found');

      const tokens = await this.generateTokens(
        user.id,
        user.email || '',
        user.username,
      );
      await this.saveRefreshToken(user.id, tokens.refreshToken);

      this.logger.log(
        `[${getRequestId()}] Token refreshed successfully userId=${user.id}`,
      );

      return tokens;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Expired or invalid refresh token');
    }
  }

  async logoutDevice(refreshToken: string) {
    const tokenHash = this.hashToken(refreshToken);

    const result = await this.prisma.refreshToken.deleteMany({
      where: { tokenHash: tokenHash },
    });

    if (result.count > 0) {
      this.logger.log(`[${getRequestId()}] Device logged out`);
    }
  }

  async logoutAll(userId: number) {
    await this.prisma.refreshToken.deleteMany({
      where: { userId },
    });

    this.logger.log(
      `[${getRequestId()}] All devices logged out userId=${userId}`,
    );
  }

  async validateGoogleUser(googleUser: {
    googleId: string;
    email: string;
    name: string;
  }) {
    const byGoogleId = await this.prisma.user.findUnique({
      where: { googleId: googleUser.googleId },
    });
    if (byGoogleId) {
      return byGoogleId;
    }

    if (googleUser.email) {
      const byEmail = await this.prisma.user.findUnique({
        where: { email: googleUser.email },
      });
      if (byEmail) {
        return this.prisma.user.update({
          where: { id: byEmail.id },
          data: { googleId: googleUser.googleId, emailVerified: true },
        });
      }
    }

    const username = await this.generateUniqueUsername(
      googleUser.email,
      googleUser.name,
    );
    return this.prisma.user.create({
      data: {
        googleId: googleUser.googleId,
        email: googleUser.email,
        username,
        emailVerified: true,
      },
    });
  }

  async issueSession(userId: number, email: string, username: string) {
    const tokens = await this.generateTokens(userId, email, username);
    await this.saveRefreshToken(userId, tokens.refreshToken);
    return tokens;
  }

  private async generateUniqueUsername(
    email: string,
    name?: string,
  ): Promise<string> {
    const raw = (name?.replace(/\s+/g, '') || email.split('@')[0] || 'player')
      .replace(/[^a-zA-Z0-9_]/g, '')
      .slice(0, 20);
    const base = raw.length >= 3 ? raw : `${raw}player`.slice(0, 20);

    let candidate = base;
    let suffix = 0;
    while (
      await this.prisma.user.findUnique({ where: { username: candidate } })
    ) {
      suffix += 1;
      candidate = `${base}_${suffix}`;
    }
    return candidate;
  }

  private async generateTokens(
    userId: number,
    email: string,
    username: string,
  ) {
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { sub: userId, email, username },
        {
          secret: this.configService.get<string>('JWT_SECRET'),
          expiresIn: this.configService.get('JWT_EXPIRATION'),
        },
      ),
      this.jwtService.signAsync(
        { sub: userId, email, username },
        {
          secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
          expiresIn: this.configService.get('JWT_REFRESH_EXPIRATION'),
        },
      ),
    ]);

    return { accessToken, refreshToken };
  }

  private async saveRefreshToken(userId: number, token: string) {
    const hashedToken = this.hashToken(token);

    const duration = this.configService.getOrThrow<number>(
      'JWT_REFRESH_EXPIRATION_IN_DAYS',
    );

    await this.prisma.refreshToken.create({
      data: {
        tokenHash: hashedToken,
        userId: userId,
        expiresAt: new Date(Date.now() + duration * 24 * 60 * 60 * 1000),
      },
    });
  }
}
