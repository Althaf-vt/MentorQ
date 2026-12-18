import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  Req,
  Res,
  ExecutionContext,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../services/auth.service.js';
import { PasswordResetService } from '../services/password-reset.service.js';
import * as express from 'express';
import { RegisterDto } from '../dto/register.dto.js';
import { LoginDto } from '../dto/login.dto.js';
import { SendOtpDto, VerifyOtpDto } from '../dto/otp.dto.js';
import {
  ForgotPasswordDto,
  ResetPasswordDto,
  VerifyResetOtpDto,
} from '../dto/password-reset.dto.js';
import {
  AuthTokenResponseDto,
  AuthMessageResponseDto,
  AuthOtpVerifyResponseDto,
  AuthPasswordResetTokenResponseDto,
} from '../types/auth.type.js';
import type { GoogleAuthRequest } from '../types/auth.type.js';
import { AUTH_CONFIG } from '../constants/auth.constants.js';
import { USER_ROLES } from '../../../common/constants/roles.constants.js';

export class GoogleAuthGuardWithState extends AuthGuard('google') {
  getAuthenticateOptions(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    return {
      state: req.query.state,
    };
  }
}

@Controller('api/v1/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordResetService: PasswordResetService,
    private readonly configService: ConfigService,
  ) {}

  @Post('register')
  async register(@Body() userData: RegisterDto): Promise<AuthMessageResponseDto> {
    return this.authService.register(userData);
  }

  @Post('login')
  async login(
    @Body() credentials: LoginDto,
    @Res({ passthrough: true }) res: express.Response,
  ): Promise<AuthTokenResponseDto> {
    const session = await this.authService.login(credentials);
    this.setRefreshCookie(res, session.refreshToken);
    return session.tokenResponse;
  }

  @Post('otp/send')
  async sendOtp(@Body() sendOtpDto: SendOtpDto): Promise<AuthMessageResponseDto> {
    return this.authService.sendOtp(sendOtpDto.email);
  }

  @Post('otp/verify')
  async verifyOtp(
    @Body() verifyOtpDto: VerifyOtpDto,
    @Res({ passthrough: true }) res: express.Response,
  ): Promise<AuthOtpVerifyResponseDto> {
    const result = await this.authService.verifyOtp(
      verifyOtpDto.email,
      verifyOtpDto.otp,
      verifyOtpDto.expectedRole,
    );
    if (result.refreshToken) {
      this.setRefreshCookie(res, result.refreshToken);
    }
    return result.response;
  }

  @Post('refresh')
  async refreshToken(
    @Req() req: express.Request,
    @Res({ passthrough: true }) res: express.Response,
  ): Promise<AuthTokenResponseDto> {
    const session = await this.authService.refreshSession(
      this.readRefreshToken(req),
    );
    this.setRefreshCookie(res, session.refreshToken);
    return session.tokenResponse;
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(
    @Body() forgotPasswordDto: ForgotPasswordDto,
  ): Promise<AuthMessageResponseDto> {
    return this.passwordResetService.requestPasswordReset(forgotPasswordDto.email);
  }

  @Post('verify-reset-otp')
  @HttpCode(HttpStatus.OK)
  async verifyResetOtp(
    @Body() verifyResetOtpDto: VerifyResetOtpDto,
  ): Promise<AuthPasswordResetTokenResponseDto> {
    return this.passwordResetService.verifyPasswordResetOtp(
      verifyResetOtpDto.email,
      verifyResetOtpDto.otp,
    );
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(
    @Body() resetPasswordDto: ResetPasswordDto,
    @Res({ passthrough: true }) res: express.Response,
  ): Promise<AuthMessageResponseDto> {
    const result = await this.passwordResetService.resetPassword(
      resetPasswordDto.resetToken,
      resetPasswordDto.newPassword,
    );
    this.clearRefreshCookie(res);
    return result;
  }

  @Post('logout')
  async logout(
    @Req() req: express.Request,
    @Res({ passthrough: true }) res: express.Response,
  ): Promise<AuthMessageResponseDto> {
    const result = await this.authService.logout(this.readRefreshToken(req));
    this.clearRefreshCookie(res);
    return result;
  }

  @Get('google')
  @UseGuards(GoogleAuthGuardWithState)
  async googleAuth(@Req() _req: express.Request): Promise<void> {}

  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  async googleAuthRedirect(
    @Req() req: GoogleAuthRequest,
    @Res() res: express.Response,
  ): Promise<void> {
    const expectedRole = req.query.state as string;
    const authResult = await this.authService.validateGoogleUser(req.user, expectedRole);
    this.setRefreshCookie(res, authResult.refreshToken);
    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || AUTH_CONFIG.DEFAULT_FRONTEND_URL;
    const loginPath = expectedRole === USER_ROLES.MENTOR ? AUTH_CONFIG.LOGIN_ROUTES.MENTOR : AUTH_CONFIG.LOGIN_ROUTES.STUDENT;
    const redirectUrl = `${frontendUrl}${loginPath}?token=${authResult.tokenResponse.access_token}&user=${encodeURIComponent(
      JSON.stringify(authResult.tokenResponse.user),
    )}`;
    return res.redirect(redirectUrl);
  }

  private readRefreshToken(req: express.Request): string | undefined {
    const cookieHeader = req.headers.cookie;
    if (!cookieHeader) {
      return undefined;
    }
    const prefix = `${AUTH_CONFIG.REFRESH_TOKEN_COOKIE_NAME}=`;
    const match = cookieHeader
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix));
    if (!match) {
      return undefined;
    }
    return match.slice(prefix.length) || undefined;
  }

  private setRefreshCookie(res: express.Response, token: string): void {
    res.cookie(AUTH_CONFIG.REFRESH_TOKEN_COOKIE_NAME, token, {
      ...this.buildRefreshCookieOptions(),
      maxAge: AUTH_CONFIG.REFRESH_TOKEN_TTL_MS,
    });
  }

  private clearRefreshCookie(res: express.Response): void {
    res.clearCookie(
      AUTH_CONFIG.REFRESH_TOKEN_COOKIE_NAME,
      this.buildRefreshCookieOptions(),
    );
  }

  private buildRefreshCookieOptions(): express.CookieOptions {
    return {
      httpOnly: true,
      secure:
        this.configService.get<string>('NODE_ENV') ===
        AUTH_CONFIG.PRODUCTION_ENV,
      sameSite: AUTH_CONFIG.REFRESH_TOKEN_COOKIE_SAME_SITE,
      path: AUTH_CONFIG.REFRESH_TOKEN_COOKIE_PATH,
    };
  }
}
