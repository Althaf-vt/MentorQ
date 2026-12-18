import { Injectable, Inject } from '@nestjs/common';
import { AppException, ErrorCode } from '../../../common/exceptions/app.exception.js';
import { UsersService } from '../../users/services/users.service.js';
import {
  OTP_REPOSITORY,
  type IOtpRepository,
} from '../repositories/otp.repository.interface.js';
import { MailService } from './mail.service.js';
import { RefreshTokenService } from './refresh-token.service.js';
import { PasswordResetTokenService } from './password-reset-token.service.js';
import { AuthDtoMapper } from '../mappers/auth.dto-mapper.js';
import { AccountStatusPolicy } from '../policies/account-status.policy.js';
import { OtpPolicy } from '../policies/otp.policy.js';
import { PasswordPolicy } from '../policies/password.policy.js';
import { TokenValidityPolicy } from '../policies/token-validity.policy.js';
import {
  AUTH_ERROR_MESSAGES,
  AUTH_MESSAGES,
  OTP_PURPOSES,
} from '../constants/auth.constants.js';
import {
  AuthMessageResponseDto,
  AuthPasswordResetTokenResponseDto,
} from '../types/auth.type.js';

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly usersService: UsersService,
    @Inject(OTP_REPOSITORY) private readonly otpRepository: IOtpRepository,
    private readonly mailService: MailService,
    private readonly refreshTokenService: RefreshTokenService,
    private readonly passwordResetTokenService: PasswordResetTokenService,
  ) {}

  async requestPasswordReset(email: string): Promise<AuthMessageResponseDto> {
    const user = await this.usersService.findByEmail(email);
    if (user) {
      const otpCode = OtpPolicy.generateCode();
      const expiresAt = OtpPolicy.buildExpiry();
      await this.otpRepository.upsertOtp(
        user.email,
        otpCode,
        expiresAt,
        OTP_PURPOSES.PASSWORD_RESET,
      );
      await this.mailService.sendPasswordResetOtp(user.email, otpCode);
    }

    return AuthDtoMapper.toMessageResponse(AUTH_MESSAGES.PASSWORD_RESET_OTP_SENT);
  }

  async verifyPasswordResetOtp(
    email: string,
    code: string,
  ): Promise<AuthPasswordResetTokenResponseDto> {
    const otp = OtpPolicy.assertUsable(
      await this.otpRepository.findUnconsumedOtp(
        email,
        code,
        OTP_PURPOSES.PASSWORD_RESET,
      ),
    );

    const user = await this.usersService.findByEmail(email);
    if (!user) {
      throw new AppException(
        ErrorCode.INVALID_OR_EXPIRED_OTP,
        AUTH_ERROR_MESSAGES.INVALID_OR_EXPIRED_OTP,
      );
    }

    AccountStatusPolicy.assertActive(user.status);

    await this.otpRepository.markAsVerified(otp.id || otp._id);
    const resetToken = this.passwordResetTokenService.signResetToken(user);
    return AuthDtoMapper.toPasswordResetTokenResponse(
      AUTH_MESSAGES.PASSWORD_RESET_OTP_VERIFIED,
      resetToken,
    );
  }

  async resetPassword(
    resetToken: string,
    newPassword: string,
  ): Promise<AuthMessageResponseDto> {
    const payload = this.passwordResetTokenService.verifyResetToken(resetToken);
    const user = await this.usersService.findByIdOrNull(payload.sub);
    if (
      !user ||
      !TokenValidityPolicy.isVersionCurrent(payload.tokenVersion, user)
    ) {
      throw new AppException(
        ErrorCode.BAD_REQUEST,
        AUTH_ERROR_MESSAGES.INVALID_OR_EXPIRED_RESET_TOKEN,
      );
    }

    AccountStatusPolicy.assertActive(user.status);

    const userId = user.id || user._id;
    const passwordHash = await PasswordPolicy.hash(newPassword);
    await this.usersService.updatePasswordAndInvalidateSessions(
      userId,
      passwordHash,
    );
    await this.refreshTokenService.revokeAllRefreshTokens(userId);

    return AuthDtoMapper.toMessageResponse(AUTH_MESSAGES.PASSWORD_RESET_SUCCESS);
  }
}
