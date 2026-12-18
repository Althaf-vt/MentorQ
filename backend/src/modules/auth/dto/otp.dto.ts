import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
} from 'class-validator';
import {
  AUTH_CONFIG,
  AUTH_VALIDATION_MESSAGES,
} from '../constants/auth.constants.js';

export class SendOtpDto {
  @IsEmail({}, { message: AUTH_VALIDATION_MESSAGES.VALID_EMAIL_REQUIRED })
  email: string;
}

export class VerifyOtpDto {
  @IsEmail({}, { message: AUTH_VALIDATION_MESSAGES.VALID_EMAIL_REQUIRED })
  email: string;

  @IsString()
  @IsNotEmpty({ message: AUTH_VALIDATION_MESSAGES.OTP_REQUIRED })
  @Length(AUTH_CONFIG.OTP_LENGTH, AUTH_CONFIG.OTP_LENGTH, {
    message: AUTH_VALIDATION_MESSAGES.OTP_LENGTH,
  })
  @Matches(AUTH_CONFIG.OTP_PATTERN, {
    message: AUTH_VALIDATION_MESSAGES.OTP_PATTERN,
  })
  otp: string;

  @IsOptional()
  @IsString()
  expectedRole?: string;
}
