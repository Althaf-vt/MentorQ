import type * as express from 'express';
export type { TokenPayload as JwtTokenPayload } from '../../../common/types/jwt-payload.type.js';

export interface AuthUserDto {
  id: string;
  fullName: string;
  email: string;
  role: string;
}

export interface AuthTokenResponseDto {
  access_token: string;
  user: AuthUserDto;
}

export interface AuthMessageResponseDto {
  message: string;
  email?: string;
}

export interface AuthOtpVerifyResponseDto {
  message: string;
  access_token?: string;
  user?: AuthUserDto;
}

export interface AuthSessionResult {
  tokenResponse: AuthTokenResponseDto;
  refreshToken: string;
}

export interface AuthOtpVerifyResult {
  response: AuthOtpVerifyResponseDto;
  refreshToken?: string;
}

export interface GoogleOAuthProfile {
  id: string;
  displayName: string;
  emails: Array<{ value: string; verified?: boolean }>;
  photos?: Array<{ value: string }>;
}

export interface GoogleAuthRequest extends express.Request {
  user: GoogleOAuthProfile;
}
