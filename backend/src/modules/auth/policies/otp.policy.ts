import { randomInt } from 'node:crypto';
import { AppException, ErrorCode } from '../../../common/exceptions/app.exception.js';
import {
  AUTH_CONFIG,
  AUTH_ERROR_MESSAGES,
} from '../constants/auth.constants.js';
import type { OtpModel } from '../types/otp.type.js';

export class OtpPolicy {
  static generateCode(): string {
    return randomInt(AUTH_CONFIG.OTP_CODE_MIN, AUTH_CONFIG.OTP_CODE_MAX + 1).toString();
  }

  static buildExpiry(): Date {
    return new Date(Date.now() + AUTH_CONFIG.OTP_EXPIRY_MS);
  }

  static assertUsable(otp: OtpModel | null): OtpModel {
    if (!otp || otp.expiresAt < new Date()) {
      throw new AppException(
        ErrorCode.INVALID_OR_EXPIRED_OTP,
        AUTH_ERROR_MESSAGES.INVALID_OR_EXPIRED_OTP,
      );
    }
    return otp;
  }
}
