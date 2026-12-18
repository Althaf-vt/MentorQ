import { Injectable, Inject } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AppException, ErrorCode } from '../../../common/exceptions/app.exception.js';
import { UsersService } from '../../users/services/users.service.js';
import { UserModel } from '../../users/types/user.type.js';
import { OTP_REPOSITORY, type IOtpRepository } from '../repositories/otp.repository.interface.js';
import { MailService } from './mail.service.js';
import { RefreshTokenService } from './refresh-token.service.js';
import { AuthDtoMapper } from '../mappers/auth.dto-mapper.js';
import { RoleVerificationPolicy } from '../policies/role-verification.policy.js';
import {
  AuthMessageResponseDto,
  AuthSessionResult,
  AuthOtpVerifyResult,
  GoogleOAuthProfile,
} from '../types/auth.type.js';
import { RegisterDto } from '../dto/register.dto.js';
import { LoginDto } from '../dto/login.dto.js';
import { USER_ROLES, TOKEN_ACTORS } from '../../../common/constants/roles.constants.js';
import { AccountStatusPolicy } from '../policies/account-status.policy.js';
import {
  AUTH_CONFIG,
  AUTH_MESSAGES,
  AUTH_ERROR_MESSAGES,
} from '../constants/auth.constants.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
    @Inject(OTP_REPOSITORY) private readonly otpRepository: IOtpRepository,
    private readonly refreshTokenService: RefreshTokenService,
  ) {}

  async register(userData: RegisterDto): Promise<AuthMessageResponseDto> {
    const existingUser = await this.usersService.findByEmail(userData.email);
    if (existingUser) {
      throw new AppException(ErrorCode.EMAIL_ALREADY_EXISTS, AUTH_ERROR_MESSAGES.EMAIL_ALREADY_EXISTS);
    }

    const hashedPassword = await bcrypt.hash(userData.password, AUTH_CONFIG.BCRYPT_SALT_ROUNDS);
    const user = await this.usersService.createUser({
      full_name: userData.fullName,
      email: userData.email,
      password_hash: hashedPassword,
      role: userData.role || USER_ROLES.STUDENT,
      is_verified: false,
    });

    await this.sendOtp(user.email);

    return AuthDtoMapper.toMessageResponse(
      AUTH_MESSAGES.REGISTRATION_SUCCESS,
      user.email,
    );
  }

  async login(credentials: LoginDto): Promise<AuthSessionResult> {
    const user = await this.usersService.findByEmail(credentials.email);
    if (!user) {
      throw new AppException(ErrorCode.INVALID_CREDENTIALS, AUTH_ERROR_MESSAGES.INVALID_CREDENTIALS);
    }

    const isPasswordValid = await bcrypt.compare(credentials.password, user.password_hash);
    if (!isPasswordValid) {
      throw new AppException(ErrorCode.INVALID_CREDENTIALS, AUTH_ERROR_MESSAGES.INVALID_CREDENTIALS);
    }

    AccountStatusPolicy.assertActive(user.status);

    RoleVerificationPolicy.assertRoleMatches(user.role, credentials.expectedRole);

    if (!user.is_verified) {
      await this.sendOtp(user.email);
      throw new AppException(ErrorCode.EMAIL_NOT_VERIFIED, AUTH_ERROR_MESSAGES.EMAIL_NOT_VERIFIED);
    }

    return this.generateSession(user);
  }

  async sendOtp(email: string): Promise<AuthMessageResponseDto> {
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + AUTH_CONFIG.OTP_EXPIRY_MS);

    await this.otpRepository.upsertOtp(email, otpCode, expiresAt);

    await this.mailService.sendOtp(email, otpCode);
    return AuthDtoMapper.toMessageResponse(AUTH_MESSAGES.OTP_SENT);
  }

  async verifyOtp(
    email: string,
    code: string,
    expectedRole?: string,
  ): Promise<AuthOtpVerifyResult> {
    const otp = await this.otpRepository.findValidOtp(email, code);
    if (!otp || (otp.expiresAt || otp.expires_at) < new Date()) {
      throw new AppException(ErrorCode.INVALID_OR_EXPIRED_OTP, AUTH_ERROR_MESSAGES.INVALID_OR_EXPIRED_OTP);
    }

    const user = await this.usersService.findByEmail(email);
    if (user) {
      AccountStatusPolicy.assertActive(user.status);
      RoleVerificationPolicy.assertRoleMatches(user.role, expectedRole);
    }

    await this.otpRepository.markAsVerified(otp.id || otp._id);

    if (!user) {
      return {
        response: AuthDtoMapper.toOtpVerifiedMessageResponse(
          AUTH_MESSAGES.OTP_VERIFIED,
        ),
      };
    }

    const updatedUser = await this.usersService.verifyUser(user.id || user._id);
    const session = await this.generateSession(updatedUser);
    return {
      response: AuthDtoMapper.toOtpVerifiedResponse(
        AUTH_MESSAGES.OTP_VERIFIED,
        session.tokenResponse,
      ),
      refreshToken: session.refreshToken,
    };
  }

  private async generateSession(user: UserModel): Promise<AuthSessionResult> {
    const id = user.id || user._id;
    const refreshToken = await this.refreshTokenService.issueRefreshToken(id);
    return AuthDtoMapper.toSessionResult(
      this.signAccessToken(user),
      user,
      refreshToken.token,
    );
  }

  private signAccessToken(user: UserModel): string {
    const payload = {
      sub: user.id || user._id,
      email: user.email,
      role: user.role,
      actor: TOKEN_ACTORS.USER,
    };
    return this.jwtService.sign(payload);
  }

  async validateGoogleUser(
    profile: GoogleOAuthProfile,
    expectedRole?: string,
  ): Promise<AuthSessionResult> {
    let user = await this.usersService.findByEmail(profile.emails[0].value);

    if (user) {
      AccountStatusPolicy.assertActive(user.status);
      RoleVerificationPolicy.assertRoleMatches(user.role, expectedRole);
    }

    if (!user) {
      user = await this.usersService.createUser({
        full_name: profile.displayName,
        email: profile.emails[0].value,
        password_hash: AUTH_CONFIG.OAUTH_PASSWORD_PLACEHOLDER,
        avatar_url: profile.photos?.[0]?.value,
        role: expectedRole || USER_ROLES.STUDENT,
        is_verified: true,
      });
    } else if (!user.is_verified) {
      user = await this.usersService.verifyUser(user.id || user._id);
    }
    return this.generateSession(user);
  }

  async refreshSession(rawToken?: string): Promise<AuthSessionResult> {
    if (!rawToken) {
      throw this.invalidRefreshToken();
    }

    const userId = await this.refreshTokenService.resolveTokenOwnerId(rawToken);
    if (!userId) {
      throw this.invalidRefreshToken();
    }

    const user = await this.usersService.findByIdOrNull(userId);
    if (!user) {
      await this.refreshTokenService.revokeAllRefreshTokens(userId);
      throw this.invalidRefreshToken();
    }

    if (!AccountStatusPolicy.isActive(user.status)) {
      await this.refreshTokenService.revokeAllRefreshTokens(userId);
      AccountStatusPolicy.assertActive(user.status);
    }

    const rotated = await this.refreshTokenService.rotateRefreshToken(rawToken);
    return AuthDtoMapper.toSessionResult(
      this.signAccessToken(user),
      user,
      rotated.token,
    );
  }

  async logout(rawToken?: string): Promise<AuthMessageResponseDto> {
    if (rawToken) {
      const userId =
        await this.refreshTokenService.resolveTokenOwnerId(rawToken);
      if (userId) {
        await this.refreshTokenService.revokeAllRefreshTokens(userId);
      }
    }
    return AuthDtoMapper.toMessageResponse(AUTH_MESSAGES.LOGGED_OUT);
  }

  private invalidRefreshToken(): AppException {
    return new AppException(
      ErrorCode.UNAUTHORIZED,
      AUTH_ERROR_MESSAGES.INVALID_REFRESH_TOKEN,
    );
  }

  async validateToken(token: string): Promise<UserModel | null> {
    try {
      const payload = this.jwtService.verify(token);
      if (payload.actor !== undefined && payload.actor !== TOKEN_ACTORS.USER) {
        return null;
      }
      const user = await this.usersService.findByIdOrNull(payload.sub);
      if (!user || !AccountStatusPolicy.isActive(user.status)) {
        return null;
      }
      return user;
    } catch {
      return null;
    }
  }
}
