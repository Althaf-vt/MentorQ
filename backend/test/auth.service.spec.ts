import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as bcrypt from 'bcrypt';
import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import { AuthService } from '../src/modules/auth/services/auth.service.js';
import { JwtStrategy } from '../src/modules/auth/strategies/jwt.strategy.js';
import { ErrorCode } from '../src/common/exceptions/app.exception.js';
import { USER_ROLES, TOKEN_ACTORS } from '../src/common/constants/roles.constants.js';
import { TOKEN_TYPES } from '../src/common/constants/token.constants.js';
import { USER_STATUS } from '../src/common/constants/user-status.constants.js';
import type { UsersService } from '../src/modules/users/services/users.service.js';
import type { MailService } from '../src/modules/auth/services/mail.service.js';
import type { RefreshTokenService } from '../src/modules/auth/services/refresh-token.service.js';
import type { IOtpRepository } from '../src/modules/auth/repositories/otp.repository.interface.js';
import type { UserModel } from '../src/modules/users/types/user.type.js';
import type { SettingsService } from '../src/modules/platform-settings/services/settings.service.js';
import type { PlatformRegistrationAvailability } from '../src/modules/platform-settings/types/platform-settings.type.js';
import {
  AUTH_ERROR_MESSAGES,
  AUTH_MESSAGES,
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
    ...overrides,
  };
}

function makeRegistrationAvailability(
  overrides: Partial<PlatformRegistrationAvailability> = {},
): PlatformRegistrationAvailability {
  return {
    allowStudentRegistration: true,
    allowMentorRegistration: true,
    ...overrides,
  };
}

const configService = {
  getOrThrow: vi.fn().mockReturnValue('test-secret'),
} as unknown as ConfigService;

describe('AuthService suspended-account enforcement', () => {
  const findByEmailMock = vi.fn();
  const findByIdOrNullMock = vi.fn();
  const findUnconsumedOtpMock = vi.fn();
  const markAsVerifiedMock = vi.fn();
  const issueRefreshTokenMock = vi.fn();
  const resolveTokenOwnerIdMock = vi.fn();
  const rotateRefreshTokenMock = vi.fn();
  const revokeAllRefreshTokensMock = vi.fn();
  const getRegistrationAvailabilityMock = vi.fn();
  const signMock = vi.fn().mockReturnValue('signed-token');
  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    issueRefreshTokenMock.mockResolvedValue({
      token: 'refresh-token-1',
      expiresAt: new Date(Date.now() + 60_000),
    });
    getRegistrationAvailabilityMock.mockResolvedValue(makeRegistrationAvailability());
    const usersService = {
      findByEmail: findByEmailMock,
      findByIdOrNull: findByIdOrNullMock,
    } as unknown as UsersService;
    const otpRepository = {
      findUnconsumedOtp: findUnconsumedOtpMock,
      markAsVerified: markAsVerifiedMock,
    } as unknown as IOtpRepository;
    const refreshTokenService = {
      issueRefreshToken: issueRefreshTokenMock,
      resolveTokenOwnerId: resolveTokenOwnerIdMock,
      rotateRefreshToken: rotateRefreshTokenMock,
      revokeAllRefreshTokens: revokeAllRefreshTokensMock,
    } as unknown as RefreshTokenService;
    service = new AuthService(
      usersService,
      { sign: signMock } as unknown as JwtService,
      {} as unknown as MailService,
      otpRepository,
      refreshTokenService,
      { getRegistrationAvailability: getRegistrationAvailabilityMock } as unknown as SettingsService,
    );
  });

  it('issues a refresh cookie token with a successful login', async () => {
    const passwordHash = await bcrypt.hash('pw', 4);
    findByEmailMock.mockResolvedValue(
      makeUser({ passwordHash, password_hash: passwordHash }),
    );

    const result = await service.login({
      email: 'student@example.com',
      password: 'pw',
    });

    expect(result.refreshToken).toBe('refresh-token-1');
    expect(result.tokenResponse.access_token).toBe('signed-token');
    expect('refresh_token' in result.tokenResponse).toBe(false);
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
    findUnconsumedOtpMock.mockResolvedValue({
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

  it('rejects suspended users on refresh and revokes their tokens', async () => {
    resolveTokenOwnerIdMock.mockResolvedValue('user-1');
    findByIdOrNullMock.mockResolvedValue(
      makeUser({ status: USER_STATUS.SUSPENDED }),
    );

    await expect(service.refreshSession('raw-token')).rejects.toMatchObject({
      code: ErrorCode.ACCOUNT_SUSPENDED,
    });
    expect(revokeAllRefreshTokensMock).toHaveBeenCalledWith('user-1');
    expect(rotateRefreshTokenMock).not.toHaveBeenCalled();
  });

  it('rotates a valid refresh token and returns a new access token', async () => {
    resolveTokenOwnerIdMock.mockResolvedValue('user-1');
    findByIdOrNullMock.mockResolvedValue(makeUser());
    rotateRefreshTokenMock.mockResolvedValue({
      userId: 'user-1',
      token: 'rotated-refresh',
      expiresAt: new Date(Date.now() + 60_000),
    });

    const result = await service.refreshSession('raw-token');

    expect(result.refreshToken).toBe('rotated-refresh');
    expect(result.tokenResponse.access_token).toBe('signed-token');
    expect(signMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sub: 'user-1',
        actor: TOKEN_ACTORS.USER,
      }),
    );
  });

  it('rejects missing, unknown, and deleted-user refresh tokens', async () => {
    await expect(service.refreshSession()).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
      message: AUTH_ERROR_MESSAGES.INVALID_REFRESH_TOKEN,
    });

    resolveTokenOwnerIdMock.mockResolvedValueOnce(null);
    await expect(service.refreshSession('unknown')).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });

    resolveTokenOwnerIdMock.mockResolvedValueOnce('deleted-user');
    findByIdOrNullMock.mockResolvedValueOnce(null);
    await expect(service.refreshSession('stale')).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    expect(revokeAllRefreshTokensMock).toHaveBeenCalledWith('deleted-user');
    expect(rotateRefreshTokenMock).not.toHaveBeenCalled();
  });

  it('revokes all tokens for the user on logout', async () => {
    resolveTokenOwnerIdMock.mockResolvedValue('user-1');

    const result = await service.logout('raw-token');

    expect(result.message).toBe(AUTH_MESSAGES.LOGGED_OUT);
    expect(revokeAllRefreshTokensMock).toHaveBeenCalledWith('user-1');
  });

  it('returns null from validateToken for suspended users', async () => {
    const jwtService = {
      verify: vi.fn().mockReturnValue({
        sub: 'user-1',
        actor: TOKEN_ACTORS.USER,
        tokenType: TOKEN_TYPES.ACCESS,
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
      {} as unknown as SettingsService,
    );

    await expect(isolated.validateToken('token')).resolves.toBeNull();
  });
});

describe('AuthService registration enforcement', () => {
  const findByEmailMock = vi.fn();
  const createUserMock = vi.fn();
  const verifyUserMock = vi.fn();
  const upsertOtpMock = vi.fn();
  const sendOtpMock = vi.fn();
  const getRegistrationAvailabilityMock = vi.fn();
  const signMock = vi.fn().mockReturnValue('signed-token');
  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    getRegistrationAvailabilityMock.mockResolvedValue(makeRegistrationAvailability());
    createUserMock.mockResolvedValue(
      makeUser({
        email: 'new@example.com',
        isVerified: false,
        is_verified: false,
      }),
    );
    verifyUserMock.mockResolvedValue(makeUser());
    const usersService = {
      findByEmail: findByEmailMock,
      createUser: createUserMock,
      verifyUser: verifyUserMock,
    } as unknown as UsersService;
    const mailService = { sendOtp: sendOtpMock } as unknown as MailService;
    const otpRepository = { upsertOtp: upsertOtpMock } as unknown as IOtpRepository;
    const refreshTokenService = {
      issueRefreshToken: vi.fn().mockResolvedValue({
        token: 'refresh-token-1',
        expiresAt: new Date(Date.now() + 60_000),
      }),
    } as unknown as RefreshTokenService;
    service = new AuthService(
      usersService,
      { sign: signMock } as unknown as JwtService,
      mailService,
      otpRepository,
      refreshTokenService,
      { getRegistrationAvailability: getRegistrationAvailabilityMock } as unknown as SettingsService,
    );
  });

  const registerPayload = {
    fullName: 'New User',
    email: 'new@example.com',
    password: 'Password1!',
  };

  it('blocks student registration when student registration is disabled', async () => {
    getRegistrationAvailabilityMock.mockResolvedValue(
      makeRegistrationAvailability({ allowStudentRegistration: false }),
    );

    await expect(
      service.register({ ...registerPayload, role: USER_ROLES.STUDENT }),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: AUTH_ERROR_MESSAGES.STUDENT_REGISTRATION_DISABLED,
    });
    expect(findByEmailMock).not.toHaveBeenCalled();
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it('blocks mentor registration when mentor registration is disabled', async () => {
    getRegistrationAvailabilityMock.mockResolvedValue(
      makeRegistrationAvailability({ allowMentorRegistration: false }),
    );

    await expect(
      service.register({ ...registerPayload, role: USER_ROLES.MENTOR }),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: AUTH_ERROR_MESSAGES.MENTOR_REGISTRATION_DISABLED,
    });
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it('defaults to student role and allows registration when enabled', async () => {
    findByEmailMock.mockResolvedValue(null);

    const result = await service.register(registerPayload);

    expect(createUserMock).toHaveBeenCalledWith(
      expect.objectContaining({
        role: USER_ROLES.STUDENT,
        is_verified: false,
      }),
    );
    expect(result.email).toBe('new@example.com');
  });

  it('rejects non-self-registerable roles such as ADMIN', async () => {
    await expect(
      service.register({ ...registerPayload, role: USER_ROLES.ADMIN }),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: AUTH_ERROR_MESSAGES.INVALID_ROLE,
    });
    expect(getRegistrationAvailabilityMock).not.toHaveBeenCalled();
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it('blocks first-time Google signup when registration is disabled', async () => {
    findByEmailMock.mockResolvedValue(null);
    getRegistrationAvailabilityMock.mockResolvedValue(
      makeRegistrationAvailability({ allowStudentRegistration: false }),
    );

    await expect(
      service.validateGoogleUser({
        id: 'google-1',
        displayName: 'New Student',
        emails: [{ value: 'new@example.com' }],
      }),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: AUTH_ERROR_MESSAGES.STUDENT_REGISTRATION_DISABLED,
    });
    expect(createUserMock).not.toHaveBeenCalled();
    expect(signMock).not.toHaveBeenCalled();
  });

  it('blocks first-time Google mentor signup when mentor registration is disabled', async () => {
    findByEmailMock.mockResolvedValue(null);
    getRegistrationAvailabilityMock.mockResolvedValue(
      makeRegistrationAvailability({ allowMentorRegistration: false }),
    );

    await expect(
      service.validateGoogleUser(
        {
          id: 'google-1',
          displayName: 'New Mentor',
          emails: [{ value: 'new@example.com' }],
        },
        USER_ROLES.MENTOR,
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: AUTH_ERROR_MESSAGES.MENTOR_REGISTRATION_DISABLED,
    });
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it('rejects first-time Google signup with a non-self-registerable role', async () => {
    findByEmailMock.mockResolvedValue(null);

    await expect(
      service.validateGoogleUser(
        {
          id: 'google-1',
          displayName: 'New Admin',
          emails: [{ value: 'new@example.com' }],
        },
        USER_ROLES.ADMIN,
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: AUTH_ERROR_MESSAGES.INVALID_ROLE,
    });
    expect(getRegistrationAvailabilityMock).not.toHaveBeenCalled();
    expect(createUserMock).not.toHaveBeenCalled();
  });

  it('does not block existing Google users when registration is disabled', async () => {
    findByEmailMock.mockResolvedValue(makeUser());
    getRegistrationAvailabilityMock.mockResolvedValue(
      makeRegistrationAvailability({
        allowStudentRegistration: false,
        allowMentorRegistration: false,
      }),
    );

    const result = await service.validateGoogleUser({
      id: 'google-1',
      displayName: 'Test Student',
      emails: [{ value: 'student@example.com' }],
    });

    expect(result.tokenResponse.access_token).toBe('signed-token');
    expect(createUserMock).not.toHaveBeenCalled();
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
    tokenType: TOKEN_TYPES.ACCESS,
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

  it('rejects password-reset tokens used as access tokens', async () => {
    await expect(
      strategy.validate({
        ...payload,
        actor: undefined,
        tokenType: TOKEN_TYPES.PASSWORD_RESET,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const jwtService = {
      verify: vi.fn().mockReturnValue({
        sub: 'user-1',
        email: 'student@example.com',
        tokenType: TOKEN_TYPES.PASSWORD_RESET,
        tokenVersion: 0,
      }),
    } as unknown as JwtService;
    const isolated = new AuthService(
      { findByIdOrNull: vi.fn().mockResolvedValue(makeUser()) } as unknown as UsersService,
      jwtService,
      {} as unknown as MailService,
      {} as unknown as IOtpRepository,
      {} as unknown as RefreshTokenService,
      {} as unknown as SettingsService,
    );

    await expect(isolated.validateToken('reset-token')).resolves.toBeNull();
  });

  it('rejects access tokens whose token version is stale', async () => {
    findByIdOrNullMock.mockResolvedValue(makeUser({ tokenVersion: 2 }));

    await expect(
      strategy.validate({ ...payload, tokenVersion: 1 }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
