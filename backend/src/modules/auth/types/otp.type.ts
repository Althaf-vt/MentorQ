import type { OtpPurpose } from '../constants/auth.constants.js';

export type { OtpPurpose };

export interface OtpModel {
  _id: string;
  id: string;
  email: string;
  otpCode: string;
  otp_code: string;
  expiresAt: Date;
  expires_at: Date;
  isVerified: boolean;
  is_verified: boolean;
  purpose: OtpPurpose;
  createdAt?: Date;
  updatedAt?: Date;
}
