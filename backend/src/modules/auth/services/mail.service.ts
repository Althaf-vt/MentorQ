import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import {
  AUTH_CONFIG,
  AUTH_EMAIL_TEMPLATES,
} from '../constants/auth.constants.js';

@Injectable()
export class MailService {
  private transporter: nodemailer.Transporter;

  constructor(private readonly configService: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host: this.configService.get<string>('SMTP_HOST'),
      port: this.configService.get<number>('SMTP_PORT'),
      secure: false,
      auth: {
        user: this.configService.get<string>('SMTP_USER'),
        pass: this.configService.get<string>('SMTP_PASS'),
      },
    });
  }

  async sendOtp(email: string, otp: string): Promise<void> {
    const expiryMinutes = AUTH_CONFIG.OTP_EXPIRY_MINUTES;
    await this.transporter.sendMail({
      from: `"MentorQ" <${this.configService.get<string>('SMTP_USER')}>`,
      to: email,
      subject: AUTH_EMAIL_TEMPLATES.VERIFICATION_SUBJECT,
      text: AUTH_EMAIL_TEMPLATES.VERIFICATION_TEXT(otp, expiryMinutes),
      html: AUTH_EMAIL_TEMPLATES.VERIFICATION_HTML(otp, expiryMinutes),
    });
  }

  async sendPasswordResetOtp(email: string, otp: string): Promise<void> {
    const expiryMinutes = AUTH_CONFIG.OTP_EXPIRY_MINUTES;
    await this.transporter.sendMail({
      from: `"MentorQ" <${this.configService.get<string>('SMTP_USER')}>`,
      to: email,
      subject: AUTH_EMAIL_TEMPLATES.PASSWORD_RESET_SUBJECT,
      text: AUTH_EMAIL_TEMPLATES.PASSWORD_RESET_TEXT(otp, expiryMinutes),
      html: AUTH_EMAIL_TEMPLATES.PASSWORD_RESET_HTML(otp, expiryMinutes),
    });
  }
}
