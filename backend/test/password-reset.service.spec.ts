import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as bcrypt from 'bcrypt';
import { PasswordResetService } from '../src/modules/auth/services/password-reset.service.js';
import { ErrorCode } from '../src/common/exceptions/app.exception.js';
import { USER_ROLES } from '../src/common/constants/roles.constants.js';
import { TOKEN_TYPES } from '../src/common/constants/token.constants.js';
import { USER_STATUS } from '../src/common/constants/user-status.constants.js';
import type { UsersService } from '../src/modules/users/services/users.service.js';
import type { MailService } from '../src/modules/auth/services/mail.service.js';
import type { RefreshTokenService } from '../src/modules/auth/services/refresh-token.service.js';
import type { PasswordResetTokenService } from '../src/modules/auth/services/password-reset-token.service.js';
import type { IOtpRepository } from '../src/modules/auth/repositories/otp.repository.interface.js';
import type { UserModel } from '../src/modules/users/types/user.type.js';
import {
  AUTH_MESSAGES,
  OTP_PURPOSES,
  TOKEN_INTENTS,
} from '../src/modules/auth/constants/auth.constants.js';

function makeUser(overrides: Partial<UserModel> = {}): UserModel {
  return {
    id: 'user-1',
    _id: 'user-1',
    fullName: 'Test Student',
    full_name: 'Test Student',
    email: 'student@example.com',
    passwordHash: 'hash',
    password_hash: 'hash',
    role: USER_ROLES.STUDENT,
    status: USER_STATUS.ACTIVE,
    isVerified: true,
    is_verified: true,
    isOnline: false,
    favoriteMentors: [],
    tokenVersion: 0,
    ...overrides,
  };
}

describe('PasswordResetService', () => {
  const findByEmailMock = vi.fn();
  const findByIdOrNullMock = vi.fn();
  const updatePasswordMock = vi.fn();
  const upsertOtpMock = vi.fn();
  const findUnconsumedOtpMock = vi.fn();
  const markAsVerifiedMock = vi.fn();
  const sendPasswordResetOtpMock = vi.fn();
  const revokeAllRefreshTokensMock = vi.fn();
  const signResetTokenMock = vi.fn();
  const verifyResetTokenMock = vi.fn();
  let service: PasswordResetService;

  beforeEach(() => {
    vi.clearAllMocks();
    const usersService = {
      findByEmail: findByEmailMock,
      findByIdOrNull: findByIdOrNullMock,
      updatePasswordAndInvalidateSessions: updatePasswordMock,
    } as unknown as UsersService;
    const otpRepository = {
      upsertOtp: upsertOtpMock,
      findUnconsumedOtp: findUnconsumedOtpMock,
      markAsVerified: markAsVerifiedMock,
    } as unknown as IOtpRepository;
    const mailService = {
      sendPasswordResetOtp: sendPasswordResetOtpMock,
    } as unknown as MailService;
    const refreshTokenService = {
      revokeAllRefreshTokens: revokeAllRefreshTokensMock,
    } as unknown as RefreshTokenService;
    const tokenService = {
      signResetToken: signResetTokenMock,
      verifyResetToken: verifyResetTokenMock,
    } as unknown as PasswordResetTokenService;

    service = new PasswordResetService(
      usersService,
      otpRepository,
      mailService,
      refreshTokenService,
      tokenService,
    );
  });

  it('returns a generic response without sending mail for unknown emails', async () => {
    findByEmailMock.mockResolvedValue(null);

    const result = await service.requestPasswordReset('missing@example.com');

    expect(result.message).toBe(AUTH_MESSAGES.PASSWORD_RESET_OTP_SENT);
    expect(upsertOtpMock).not.toHaveBeenCalled();
    expect(sendPasswordResetOtpMock).not.toHaveBeenCalled();
  });

  it('stores a password-reset OTP and mails it for existing users', async () => {
    findByEmailMock.mockResolvedValue(makeUser());

    const result = await service.requestPasswordReset('student@example.com');

    expect(result.message).toBe(AUTH_MESSAGES.PASSWORD_RESET_OTP_SENT);
    expect(upsertOtpMock).toHaveBeenCalledWith(
      'student@example.com',
      expect.stringMatching(/^\d{6}$/),
      expect.any(Date),
      OTP_PURPOSES.PASSWORD_RESET,
    );
    expect(sendPasswordResetOtpMock).toHaveBeenCalledWith(
      'student@example.com',
      expect.stringMatching(/^\d{6}$/),
    );
  });

  it('consumes a valid reset OTP and returns a reset token', async () => {
    findUnconsumedOtpMock.mockResolvedValue({
      id: 'otp-1',
      expiresAt: new Date(Date.now() + 60_000),
    });
    findByEmailMock.mockResolvedValue(makeUser());
    signResetTokenMock.mockReturnValue('reset-token');

    const result = await service.verifyPasswordResetOtp(
      'student@example.com',
      '123456',
    );

    expect(findUnconsumedOtpMock).toHaveBeenCalledWith(
      'student@example.com',
      '123456',
      OTP_PURPOSES.PASSWORD_RESET,
    );
    expect(markAsVerifiedMock).toHaveBeenCalledWith('otp-1');
    expect(result).toEqual({
      message: AUTH_MESSAGES.PASSWORD_RESET_OTP_VERIFIED,
      resetToken: 'reset-token',
    });
  });

  it('rejects expired reset OTPs without consuming them', async () => {
    findUnconsumedOtpMock.mockResolvedValue({
      id: 'otp-1',
      expiresAt: new Date(Date.now() - 60_000),
    });

    await expect(
      service.verifyPasswordResetOtp('student@example.com', '123456'),
    ).rejects.toMatchObject({
      code: ErrorCode.INVALID_OR_EXPIRED_OTP,
    });
    expect(markAsVerifiedMock).not.toHaveBeenCalled();
  });

  it('hashes the new password, bumps token version, and revokes refresh tokens', async () => {
    verifyResetTokenMock.mockReturnValue({
      sub: 'user-1',
      email: 'student@example.com',
      tokenType: TOKEN_TYPES.PASSWORD_RESET,
      intent: TOKEN_INTENTS.PASSWORD_RESET,
      tokenVersion: 0,
    });
    findByIdOrNullMock.mockResolvedValue(makeUser({ tokenVersion: 0 }));

    const result = await service.resetPassword('reset-token', 'new-password');

    expect(result.message).toBe(AUTH_MESSAGES.PASSWORD_RESET_SUCCESS);
    expect(updatePasswordMock).toHaveBeenCalledWith(
      'user-1',
      expect.any(String),
    );
    const passwordHash = updatePasswordMock.mock.calls[0][1] as string;
    expect(await bcrypt.compare('new-password', passwordHash)).toBe(true);
    expect(revokeAllRefreshTokensMock).toHaveBeenCalledWith('user-1');
  });

  it('rejects a reset token whose version no longer matches the user', async () => {
    verifyResetTokenMock.mockReturnValue({
      sub: 'user-1',
      email: 'student@example.com',
      tokenType: TOKEN_TYPES.PASSWORD_RESET,
      intent: TOKEN_INTENTS.PASSWORD_RESET,
      tokenVersion: 0,
    });
    findByIdOrNullMock.mockResolvedValue(makeUser({ tokenVersion: 1 }));

    await expect(
      service.resetPassword('reset-token', 'new-password'),
    ).rejects.toMatchObject({
      code: ErrorCode.BAD_REQUEST,
    });
    expect(updatePasswordMock).not.toHaveBeenCalled();
    expect(revokeAllRefreshTokensMock).not.toHaveBeenCalled();
  });

  it('rejects password reset for suspended users', async () => {
    verifyResetTokenMock.mockReturnValue({
      sub: 'user-1',
      email: 'student@example.com',
      tokenType: TOKEN_TYPES.PASSWORD_RESET,
      intent: TOKEN_INTENTS.PASSWORD_RESET,
      tokenVersion: 0,
    });
    findByIdOrNullMock.mockResolvedValue(
      makeUser({ status: USER_STATUS.SUSPENDED }),
    );

    await expect(
      service.resetPassword('reset-token', 'new-password'),
    ).rejects.toMatchObject({
      code: ErrorCode.ACCOUNT_SUSPENDED,
    });
    expect(updatePasswordMock).not.toHaveBeenCalled();
  });
});
