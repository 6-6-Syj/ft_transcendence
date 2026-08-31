import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';
import { ConfigService } from '@nestjs/config';
import { getRequestId } from '../common/context/request.context';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  private resend: Resend;

  constructor(private configService: ConfigService) {
    this.resend = new Resend(this.configService.get('RESEND_API_KEY'));
  }

  private async send(to: string, subject: string, html: string) {
    const rid = getRequestId();
    this.logger.log(`[${rid}] Sending "${subject}" via Resend`);
    try {
      const result = await this.resend.emails.send({
        from: this.configService.getOrThrow('RESEND_FROM'),
        to,
        subject,
        html,
      });
      if (result.error) {
        this.logger.error(`[${rid}] Resend API error: ${result.error.message}`);
        return;
      }
      this.logger.log(`[${rid}] Sent (Resend ID: ${result.data?.id})`);
    } catch (error) {
      this.logger.error(
        `[${rid}] Failed to send email`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async sendVerificationEmail(to: string, token: string) {
    const verificationUrl = `${this.configService.get('FRONTEND_URL')}/verify-email?token=${token}`;
    await this.send(
      this.configService.getOrThrow('TEST_EMAIL'),
      'Verify Your Email Address',
      `
        <h2>Welcome to the game! ${to}</h2>
        <p>To activate your account, click the link below:</p>
        <a href="${verificationUrl}" style="background:#000;color:#fff;padding:10px 20px;text-decoration:none;border-radius:5px;display:inline-block;">
          Verify My Email
        </a>
        <p>If the button doesn't work, copy and paste this URL into your browser:</p>
        <p><code>${verificationUrl}</code></p>
        <p>This link will expire in 24 hours.</p>
        <p>If you did not create an account, please ignore this email.</p>
      `,
    );
  }

  async sendEmailChangeConfirmation(to: string, token: string) {
    const confirmUrl = `${this.configService.get('FRONTEND_URL')}/confirm-email-change?token=${token}`;

    await this.send(
      this.configService.getOrThrow('TEST_EMAIL'),
      'Confirm Your New Email Address',
      `
      <h2>Confirm your new email address ${to}</h2>
      <p>To finish moving your account to this address, click the link below:</p>
      <a
        href="${confirmUrl}"
        style="background:#000;color:#fff;padding:10px 20px;text-decoration:none;border-radius:5px;display:inline-block;"
      >
        Confirm My New Email
      </a>
      <p>If the button doesn't work, copy and paste this URL into your browser:</p>
      <p><code>${confirmUrl}</code></p>
      <p>
        This link will expire in 1 hour. Until you click it, your account keeps
        its current address.
      </p>
      <p>If you did not request this change, please ignore this email.</p>
    `,
    );
  }

  async sendPasswordResetEmail(to: string, token: string) {
    const resetUrl = `${this.configService.get('FRONTEND_URL')}/reset-password?token=${token}`;

    await this.send(
      this.configService.getOrThrow('TEST_EMAIL'),
      'Reset Your Password',
      `
      <h2>Password Reset Request</h2>
      <p>To reset your password, click the link below:</p>
      <a
        href="${resetUrl}"
        style="background:#dc3545;color:#fff;padding:10px 20px;text-decoration:none;border-radius:5px;display:inline-block;"
      >
        Reset My Password
      </a>
      <p>If the button doesn't work, copy and paste this URL into your browser:</p>
      <p><code>${resetUrl}</code></p>
      <p>This link will expire in 1 hour.</p>
      <p>If you did not request a password reset, please ignore this email.</p>
    `,
    );
  }
}
