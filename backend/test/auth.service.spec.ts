import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as bcrypt from 'bcrypt';
import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import { AuthService } from '../src/modules/auth/services/auth.service.js';
import { JwtStrategy } from '../src/modules/auth/strategies/jwt.strategy.js';
import { ErrorCode } from '../src/common/exceptions/app.exception.js';
import { USER_ROLES, TOKEN_ACTORS } from '../src/common/constants/roles.constants.js';
import { USER_STATUS } from '../src/common/constants/user-status.constants.js';
import type { UsersService } from '../src/modules/users/services/users.service.js';
import type { MailService } from '../src/modules/auth/services/mail.service.js';
import type { RefreshTokenService } from '../src/modules/auth/services/refresh-token.service.js';
import type { IOtpRepository } from '../src/modules/auth/repositories/otp.repository.interface.js';
import type { UserModel } from '../src/modules/users/types/user.type.js';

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
    ...overrides,
  };
}

const configService = {
  getOrThrow: vi.fn().mockReturnValue('test-secret'),
} as unknown as ConfigService;

describe('AuthService suspended-account enforcement', () => {
  const findByEmailMock = vi.fn();
  const findByIdMock = vi.fn();
  const findValidOtpMock = vi.fn();
  const markAsVerifiedMock = vi.fn();
  const issueRefreshTokenMock = vi.fn();
  const signMock = vi.fn().mockReturnValue('signed-token');
  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    issueRefreshTokenMock.mockResolvedValue({
      token: 'refresh-token-1',
      expiresAt: new Date(Date.now() + 60_000),
    });
    const usersService = {
      findByEmail: findByEmailMock,
      findById: findByIdMock,
    } as unknown as UsersService;
    const otpRepository = {
      findValidOtp: findValidOtpMock,
      markAsVerified: markAsVerifiedMock,
    } as unknown as IOtpRepository;
    const refreshTokenService = {
      issueRefreshToken: issueRefreshTokenMock,
    } as unknown as RefreshTokenService;
    service = new AuthService(
      usersService,
      { sign: signMock } as unknown as JwtService,
      {} as unknown as MailService,
      otpRepository,
      refreshTokenService,
    );
  });

  it('issues a refresh token with a successful login', async () => {
    const passwordHash = await bcrypt.hash('pw', 4);
    findByEmailMock.mockResolvedValue(
      makeUser({ passwordHash, password_hash: passwordHash }),
    );

    const result = await service.login({
      email: 'student@example.com',
      password: 'pw',
    });

    expect(result.refresh_token).toBe('refresh-token-1');
    expect(issueRefreshTokenMock).toHaveBeenCalledWith('user-1');
  });

  it('rejects suspended users at password login', async () => {
    const passwordHash = await bcrypt.hash('pw', 4);
    findByEmailMock.mockResolvedValue(
      makeUser({
        status: USER_STATUS.SUSPENDED,
        passwordHash,
        password_hash: passwordHash,
      }),
    );

    await expect(
      service.login({ email: 'student@example.com', password: 'pw' }),
    ).rejects.toMatchObject({
      code: ErrorCode.ACCOUNT_SUSPENDED,
    });
    expect(signMock).not.toHaveBeenCalled();
  });

  it('rejects suspended users at OTP verification without consuming the OTP', async () => {
    findValidOtpMock.mockResolvedValue({
      id: 'otp-1',
      expiresAt: new Date(Date.now() + 60_000),
    });
    findByEmailMock.mockResolvedValue(
      makeUser({ status: USER_STATUS.SUSPENDED }),
    );

    await expect(
      service.verifyOtp('student@example.com', '123456'),
    ).rejects.toMatchObject({
      code: ErrorCode.ACCOUNT_SUSPENDED,
    });
    expect(markAsVerifiedMock).not.toHaveBeenCalled();
  });

  it('rejects suspended users at Google sign-in', async () => {
    findByEmailMock.mockResolvedValue(
      makeUser({ status: USER_STATUS.SUSPENDED }),
    );

    await expect(
      service.validateGoogleUser({
        id: 'google-1',
        displayName: 'Test Student',
        emails: [{ value: 'student@example.com' }],
      }),
    ).rejects.toMatchObject({
      code: ErrorCode.ACCOUNT_SUSPENDED,
    });
    expect(signMock).not.toHaveBeenCalled();
  });

  it('rejects suspended users on refresh', async () => {
    findByIdMock.mockResolvedValue(
      makeUser({ status: USER_STATUS.SUSPENDED }),
    );

    await expect(
      service.refreshToken({
        id: 'user-1',
        email: 'student@example.com',
        role: USER_ROLES.STUDENT,
      }),
    ).rejects.toMatchObject({
      code: ErrorCode.ACCOUNT_SUSPENDED,
    });
  });

  it('returns null from validateToken for suspended users', async () => {
    const jwtService = {
      verify: vi.fn().mockReturnValue({
        sub: 'user-1',
        actor: TOKEN_ACTORS.USER,
      }),
    } as unknown as JwtService;
    const usersService = {
      findByIdOrNull: vi
        .fn()
        .mockResolvedValue(makeUser({ status: USER_STATUS.SUSPENDED })),
    } as unknown as UsersService;
    const isolated = new AuthService(
      usersService,
      jwtService,
      {} as unknown as MailService,
      {} as unknown as IOtpRepository,
      {} as unknown as RefreshTokenService,
    );

    await expect(isolated.validateToken('token')).resolves.toBeNull();
  });
});

describe('JwtStrategy database status checks', () => {
  const findByIdOrNullMock = vi.fn();
  const usersService = {
    findByIdOrNull: findByIdOrNullMock,
  } as unknown as UsersService;
  let strategy: JwtStrategy;

  beforeEach(() => {
    vi.clearAllMocks();
    strategy = new JwtStrategy(configService, usersService);
  });

  const payload = {
    sub: 'user-1',
    email: 'student@example.com',
    role: USER_ROLES.STUDENT,
    actor: TOKEN_ACTORS.USER,
  };

  it('accepts active users', async () => {
    findByIdOrNullMock.mockResolvedValue(makeUser());

    await expect(strategy.validate(payload)).resolves.toEqual({
      id: 'user-1',
      email: 'student@example.com',
      role: USER_ROLES.STUDENT,
    });
  });

  it('rejects suspended users with account suspended error', async () => {
    findByIdOrNullMock.mockResolvedValue(
      makeUser({ status: USER_STATUS.SUSPENDED }),
    );

    await expect(strategy.validate(payload)).rejects.toMatchObject({
      code: ErrorCode.ACCOUNT_SUSPENDED,
    });
  });

  it('rejects deleted users', async () => {
    findByIdOrNullMock.mockResolvedValue(null);

    await expect(strategy.validate(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects admin tokens and invalid stored roles', async () => {
    await expect(
      strategy.validate({ ...payload, actor: TOKEN_ACTORS.ADMIN }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    findByIdOrNullMock.mockResolvedValue(makeUser({ role: 'UNKNOWN_ROLE' }));
    await expect(strategy.validate(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
