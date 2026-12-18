import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { AuthController } from '../src/modules/auth/controllers/auth.controller.js';
import type {
  AuthService,
} from '../src/modules/auth/services/auth.service.js';
import type {
  PasswordResetService,
} from '../src/modules/auth/services/password-reset.service.js';
import type {
  GoogleAuthRequest,
} from '../src/modules/auth/types/auth.type.js';
import type { LoginDto } from '../src/modules/auth/dto/login.dto.js';
import type { VerifyOtpDto } from '../src/modules/auth/dto/otp.dto.js';
import { AUTH_CONFIG } from '../src/modules/auth/constants/auth.constants.js';

const session = {
  tokenResponse: {
    access_token: 'access-token',
    user: {
      id: 'user-1',
      fullName: 'Test Student',
      email: 'student@example.com',
      role: 'STUDENT',
    },
  },
  refreshToken: 'refresh-token',
};

function makeResponse() {
  return {
    cookie: vi.fn(),
    clearCookie: vi.fn(),
    redirect: vi.fn(),
  };
}

describe('AuthController refresh cookie plumbing', () => {
  const loginMock = vi.fn();
  const verifyOtpMock = vi.fn();
  const refreshSessionMock = vi.fn();
  const logoutMock = vi.fn();
  const validateGoogleUserMock = vi.fn();
  const requestPasswordResetMock = vi.fn();
  const verifyPasswordResetOtpMock = vi.fn();
  const resetPasswordMock = vi.fn();
  let nodeEnv = 'development';
  const configGetMock = vi.fn((key: string) => {
    if (key === 'NODE_ENV') return nodeEnv;
    if (key === 'FRONTEND_URL') return 'https://frontend.test';
    return undefined;
  });
  let controller: AuthController;

  beforeEach(() => {
    vi.clearAllMocks();
    nodeEnv = 'development';
    const authService = {
      login: loginMock,
      verifyOtp: verifyOtpMock,
      refreshSession: refreshSessionMock,
      logout: logoutMock,
      validateGoogleUser: validateGoogleUserMock,
    } as unknown as AuthService;
    const passwordResetService = {
      requestPasswordReset: requestPasswordResetMock,
      verifyPasswordResetOtp: verifyPasswordResetOtpMock,
      resetPassword: resetPasswordMock,
    } as unknown as PasswordResetService;
    const configService = {
      get: configGetMock,
    } as unknown as ConfigService;
    controller = new AuthController(
      authService,
      passwordResetService,
      configService,
    );
  });

  it('sets an httpOnly refresh cookie on login without exposing it in the body', async () => {
    loginMock.mockResolvedValue(session);
    const res = makeResponse();

    const result = await controller.login(
      { email: 'student@example.com', password: 'pw' } as LoginDto,
      res as unknown as Response,
    );

    expect(res.cookie).toHaveBeenCalledWith(
      AUTH_CONFIG.REFRESH_TOKEN_COOKIE_NAME,
      'refresh-token',
      {
        httpOnly: true,
        secure: false,
        sameSite: AUTH_CONFIG.REFRESH_TOKEN_COOKIE_SAME_SITE,
        path: AUTH_CONFIG.REFRESH_TOKEN_COOKIE_PATH,
        maxAge: AUTH_CONFIG.REFRESH_TOKEN_TTL_MS,
      },
    );
    expect(result).toBe(session.tokenResponse);
  });

  it('marks the refresh cookie secure in production', async () => {
    nodeEnv = 'production';
    loginMock.mockResolvedValue(session);
    const res = makeResponse();

    await controller.login(
      { email: 'student@example.com', password: 'pw' } as LoginDto,
      res as unknown as Response,
    );

    expect(res.cookie).toHaveBeenCalledWith(
      AUTH_CONFIG.REFRESH_TOKEN_COOKIE_NAME,
      'refresh-token',
      expect.objectContaining({ secure: true, httpOnly: true }),
    );
  });

  it('sets a cookie only when OTP verification issues tokens', async () => {
    verifyOtpMock.mockResolvedValueOnce({
      response: {
        message: 'OTP verified',
        access_token: 'access-token',
        user: session.tokenResponse.user,
      },
      refreshToken: 'refresh-token',
    });
    const withTokens = makeResponse();

    await controller.verifyOtp(
      { email: 'student@example.com', otp: '123456' } as VerifyOtpDto,
      withTokens as unknown as Response,
    );

    expect(withTokens.cookie).toHaveBeenCalledWith(
      AUTH_CONFIG.REFRESH_TOKEN_COOKIE_NAME,
      'refresh-token',
      expect.any(Object),
    );

    verifyOtpMock.mockResolvedValueOnce({
      response: { message: 'OTP verified' },
    });
    const withoutTokens = makeResponse();

    await controller.verifyOtp(
      { email: 'unknown@example.com', otp: '123456' } as VerifyOtpDto,
      withoutTokens as unknown as Response,
    );

    expect(withoutTokens.cookie).not.toHaveBeenCalled();
  });

  it('reads the refresh cookie and rotates it on refresh', async () => {
    refreshSessionMock.mockResolvedValue(session);
    const req = {
      headers: {
        cookie: `theme=dark; ${AUTH_CONFIG.REFRESH_TOKEN_COOKIE_NAME}=raw-token`,
      },
    } as unknown as Request;
    const res = makeResponse();

    const result = await controller.refreshToken(
      req,
      res as unknown as Response,
    );

    expect(refreshSessionMock).toHaveBeenCalledWith('raw-token');
    expect(res.cookie).toHaveBeenCalledWith(
      AUTH_CONFIG.REFRESH_TOKEN_COOKIE_NAME,
      'refresh-token',
      expect.any(Object),
    );
    expect(result).toBe(session.tokenResponse);
  });

  it('clears the refresh cookie on logout', async () => {
    logoutMock.mockResolvedValue({ message: 'Logged out successfully' });
    const req = {
      headers: {
        cookie: `${AUTH_CONFIG.REFRESH_TOKEN_COOKIE_NAME}=raw-token`,
      },
    } as unknown as Request;
    const res = makeResponse();

    const result = await controller.logout(req, res as unknown as Response);

    expect(logoutMock).toHaveBeenCalledWith('raw-token');
    expect(res.clearCookie).toHaveBeenCalledWith(
      AUTH_CONFIG.REFRESH_TOKEN_COOKIE_NAME,
      {
        httpOnly: true,
        secure: false,
        sameSite: AUTH_CONFIG.REFRESH_TOKEN_COOKIE_SAME_SITE,
        path: AUTH_CONFIG.REFRESH_TOKEN_COOKIE_PATH,
      },
    );
    expect(result.message).toBe('Logged out successfully');
  });

  it('clears the refresh cookie after a password reset', async () => {
    resetPasswordMock.mockResolvedValue({ message: 'Password reset successfully.' });
    const res = makeResponse();

    const result = await controller.resetPassword(
      {
        resetToken: 'reset-token',
        newPassword: 'new-password',
      },
      res as unknown as Response,
    );

    expect(resetPasswordMock).toHaveBeenCalledWith(
      'reset-token',
      'new-password',
    );
    expect(res.clearCookie).toHaveBeenCalledWith(
      AUTH_CONFIG.REFRESH_TOKEN_COOKIE_NAME,
      expect.objectContaining({ httpOnly: true }),
    );
    expect(result.message).toBe('Password reset successfully.');
  });

  it('sets the refresh cookie before redirecting the Google callback', async () => {
    validateGoogleUserMock.mockResolvedValue(session);
    const req = {
      query: { state: 'STUDENT' },
      user: {
        id: 'google-1',
        displayName: 'Test Student',
        emails: [{ value: 'student@example.com' }],
      },
    } as unknown as GoogleAuthRequest;
    const res = makeResponse();

    await controller.googleAuthRedirect(req, res as unknown as Response);

    expect(res.cookie).toHaveBeenCalledWith(
      AUTH_CONFIG.REFRESH_TOKEN_COOKIE_NAME,
      'refresh-token',
      expect.any(Object),
    );
    expect(res.redirect).toHaveBeenCalledWith(
      expect.stringContaining('token=access-token'),
    );
  });
});
