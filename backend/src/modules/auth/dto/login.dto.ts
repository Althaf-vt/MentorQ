import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { AUTH_VALIDATION_MESSAGES } from '../constants/auth.constants.js';

export class LoginDto {
  @IsEmail({}, { message: AUTH_VALIDATION_MESSAGES.VALID_EMAIL_REQUIRED })
  email: string;

  @IsString()
  @IsNotEmpty({ message: AUTH_VALIDATION_MESSAGES.PASSWORD_REQUIRED })
  password: string;

  @IsOptional()
  @IsString()
  expectedRole?: string;
}
