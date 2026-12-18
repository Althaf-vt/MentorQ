import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Length,
  Matches,
  MinLength,
} from 'class-validator';
import {
  AUTH_CONFIG,
  AUTH_VALIDATION_MESSAGES,
} from '../constants/auth.constants.js';

export class ForgotPasswordDto {
  @IsEmail({}, { message: AUTH_VALIDATION_MESSAGES.VALID_EMAIL_REQUIRED })
  email: string;
}

export class VerifyResetOtpDto {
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
}

export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty({ message: AUTH_VALIDATION_MESSAGES.RESET_TOKEN_REQUIRED })
  resetToken: string;

  @IsString()
  @IsNotEmpty({ message: AUTH_VALIDATION_MESSAGES.NEW_PASSWORD_REQUIRED })
  @MinLength(AUTH_CONFIG.PASSWORD_MIN_LENGTH, {
    message: AUTH_VALIDATION_MESSAGES.PASSWORD_TOO_SHORT,
  })
  newPassword: string;
}
