import { UserModel } from '../../users/types/user.type.js';
import {
  AuthMessageResponseDto,
  AuthOtpVerifyResponseDto,
  AuthPasswordResetTokenResponseDto,
  AuthSessionResult,
  AuthTokenResponseDto,
} from '../types/auth.type.js';

export class AuthDtoMapper {
  static toTokenResponse(
    accessToken: string,
    user: UserModel,
  ): AuthTokenResponseDto {
    const id = user.id || user._id;
    const fullName = user.fullName || user.full_name || '';
    return {
      access_token: accessToken,
      user: {
        id,
        fullName,
        email: user.email,
        role: user.role,
      },
    };
  }

  static toSessionResult(
    accessToken: string,
    user: UserModel,
    refreshToken: string,
  ): AuthSessionResult {
    return {
      tokenResponse: this.toTokenResponse(accessToken, user),
      refreshToken,
    };
  }

  static toOtpVerifiedResponse(
    message: string,
    tokenResponse: AuthTokenResponseDto,
  ): AuthOtpVerifyResponseDto {
    return {
      message,
      access_token: tokenResponse.access_token,
      user: tokenResponse.user,
    };
  }

  static toOtpVerifiedMessageResponse(
    message: string,
  ): AuthOtpVerifyResponseDto {
    return { message };
  }

  static toPasswordResetTokenResponse(
    message: string,
    resetToken: string,
  ): AuthPasswordResetTokenResponseDto {
    return { message, resetToken };
  }

  static toMessageResponse(
    message: string,
    email?: string,
  ): AuthMessageResponseDto {
    return {
      message,
      ...(email ? { email } : {}),
    };
  }
}
