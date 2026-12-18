import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import {
  AUTH_CONFIG,
  AUTH_VALIDATION_MESSAGES,
  SELF_REGISTERABLE_ROLES,
} from '../constants/auth.constants.js';

export class RegisterDto {
  @IsEmail({}, { message: AUTH_VALIDATION_MESSAGES.VALID_EMAIL_REQUIRED })
  email: string;

  @IsString()
  @IsNotEmpty({ message: AUTH_VALIDATION_MESSAGES.FULL_NAME_REQUIRED })
  fullName: string;

  @IsString()
  @MinLength(AUTH_CONFIG.PASSWORD_MIN_LENGTH, {
    message: AUTH_VALIDATION_MESSAGES.PASSWORD_TOO_SHORT,
  })
  password: string;

  @IsOptional()
  @IsString()
  @IsIn(SELF_REGISTERABLE_ROLES, {
    message: AUTH_VALIDATION_MESSAGES.ROLE_INVALID,
  })
  role?: string;
}
