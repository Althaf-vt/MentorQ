import { OtpModel, OtpPurpose } from '../types/otp.type.js';

export const OTP_REPOSITORY = Symbol('OTP_REPOSITORY');

export interface IOtpRepository {
  upsertOtp(
    email: string,
    otpCode: string,
    expiresAt: Date,
    purpose: OtpPurpose,
  ): Promise<OtpModel>;
  findUnconsumedOtp(
    email: string,
    otpCode: string,
    purpose: OtpPurpose,
  ): Promise<OtpModel | null>;
  markAsVerified(otpId: string): Promise<OtpModel | null>;
}
