import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AppException, ErrorCode } from '../../../common/exceptions/app.exception.js';
import { TOKEN_TYPES } from '../../../common/constants/token.constants.js';
import { UserModel } from '../../users/types/user.type.js';
import {
  AUTH_CONFIG,
  AUTH_ERROR_MESSAGES,
  TOKEN_INTENTS,
} from '../constants/auth.constants.js';
import { PasswordResetTokenPayload } from '../types/auth.type.js';

@Injectable()
export class PasswordResetTokenService {
  constructor(private readonly jwtService: JwtService) {}

  signResetToken(user: UserModel): string {
    const payload: PasswordResetTokenPayload = {
      sub: user.id || user._id,
      email: user.email,
      tokenType: TOKEN_TYPES.PASSWORD_RESET,
      intent: TOKEN_INTENTS.PASSWORD_RESET,
      tokenVersion: user.tokenVersion ?? 0,
    };
    return this.jwtService.sign(payload, {
      expiresIn: AUTH_CONFIG.PASSWORD_RESET_TOKEN_TTL,
    });
  }

  verifyResetToken(resetToken: string): PasswordResetTokenPayload {
    let payload: PasswordResetTokenPayload;
    try {
      payload = this.jwtService.verify<PasswordResetTokenPayload>(resetToken);
    } catch {
      throw this.invalidResetToken();
    }

    if (
      !payload ||
      payload.tokenType !== TOKEN_TYPES.PASSWORD_RESET ||
      payload.intent !== TOKEN_INTENTS.PASSWORD_RESET ||
      typeof payload.tokenVersion !== 'number'
    ) {
      throw this.invalidResetToken();
    }

    return payload;
  }

  private invalidResetToken(): AppException {
    return new AppException(
      ErrorCode.BAD_REQUEST,
      AUTH_ERROR_MESSAGES.INVALID_OR_EXPIRED_RESET_TOKEN,
    );
  }
}
