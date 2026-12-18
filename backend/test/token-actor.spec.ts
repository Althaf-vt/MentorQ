import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import * as bcrypt from 'bcrypt';
import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import { JwtStrategy } from '../src/modules/auth/strategies/jwt.strategy.js';
import { AdminJwtStrategy } from '../src/modules/admin/strategies/admin-jwt.strategy.js';
import { AuthService } from '../src/modules/auth/services/auth.service.js';
import { AdminAuthService } from '../src/modules/admin/services/admin-auth.service.js';
import { TOKEN_ACTORS, USER_ROLES } from '../src/common/constants/roles.constants.js';
import { TOKEN_TYPES } from '../src/common/constants/token.constants.js';
import { USER_STATUS } from '../src/common/constants/user-status.constants.js';
import {
  AdminRole,
  AdminStatus,
  type AdminModel,
} from '../src/modules/admin/types/admin.type.js';
import type { IAdminRepository } from '../src/modules/admin/repositories/admin.repository.interface.js';
import type { UsersService } from '../src/modules/users/services/users.service.js';
import type { MailService } from '../src/modules/auth/services/mail.service.js';
import type { RefreshTokenService } from '../src/modules/auth/services/refresh-token.service.js';
import type { IOtpRepository } from '../src/modules/auth/repositories/otp.repository.interface.js';
import type { SettingsService } from '../src/modules/platform-settings/services/settings.service.js';
import type { UserModel } from '../src/modules/users/types/user.type.js';

const configService = {
  getOrThrow: vi.fn().mockReturnValue('test-secret'),
} as unknown as ConfigService;

function makeAdmin(overrides: Partial<AdminModel> = {}): AdminModel {
  return {
    id: 'admin-1',
    email: 'admin@example.com',
    passwordHash: 'hash',
    role: AdminRole.ADMIN,
    status: AdminStatus.ACTIVE,
    ...overrides,
  };
}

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

describe('JwtStrategy actor checks', () => {
  const findByIdOrNullMock = vi.fn();
  const usersService = {
    findByIdOrNull: findByIdOrNullMock,
  } as unknown as UsersService;
  let strategy: JwtStrategy;

  beforeEach(() => {
    vi.clearAllMocks();
    findByIdOrNullMock.mockResolvedValue(makeUser());
    strategy = new JwtStrategy(configService, usersService);
  });

  it('accepts user tokens and returns the authenticated user', async () => {
    const result = await strategy.validate({
      sub: 'user-1',
      email: 'student@example.com',
      role: USER_ROLES.STUDENT,
      actor: TOKEN_ACTORS.USER,
      tokenType: TOKEN_TYPES.ACCESS,
    });

    expect(result).toEqual({
      id: 'user-1',
      email: 'student@example.com',
      role: USER_ROLES.STUDENT,
    });
  });

  it('accepts user tokens without an actor claim', async () => {
    const result = await strategy.validate({
      sub: 'user-1',
      email: 'student@example.com',
      role: USER_ROLES.STUDENT,
      tokenType: TOKEN_TYPES.ACCESS,
    });

    expect(result.id).toBe('user-1');
  });

  it('rejects password-reset tokens', async () => {
    await expect(
      strategy.validate({
        sub: 'user-1',
        email: 'student@example.com',
        role: USER_ROLES.STUDENT,
        tokenType: TOKEN_TYPES.PASSWORD_RESET,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects admin tokens', async () => {
    await expect(
      strategy.validate({
        sub: 'admin-1',
        email: 'admin@example.com',
        role: USER_ROLES.ADMIN,
        actor: TOKEN_ACTORS.ADMIN,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('AdminJwtStrategy', () => {
  const findByIdMock = vi.fn();
  const adminRepository = { findById: findByIdMock } as unknown as IAdminRepository;
  let strategy: AdminJwtStrategy;

  beforeEach(() => {
    vi.clearAllMocks();
    strategy = new AdminJwtStrategy(configService, adminRepository);
  });

  it('accepts active admins with an admin token', async () => {
    findByIdMock.mockResolvedValue(makeAdmin());

    const result = await strategy.validate({
      sub: 'admin-1',
      email: 'admin@example.com',
      role: USER_ROLES.ADMIN,
      actor: TOKEN_ACTORS.ADMIN,
    });

    expect(result).toEqual({
      id: 'admin-1',
      email: 'admin@example.com',
      role: USER_ROLES.ADMIN,
      actor: TOKEN_ACTORS.ADMIN,
    });
  });

  it('rejects user tokens before looking up an admin', async () => {
    await expect(
      strategy.validate({
        sub: 'user-1',
        email: 'student@example.com',
        role: USER_ROLES.STUDENT,
        actor: TOKEN_ACTORS.USER,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(findByIdMock).not.toHaveBeenCalled();
  });

  it('rejects admin tokens for missing or suspended admins', async () => {
    findByIdMock.mockResolvedValueOnce(null);
    await expect(
      strategy.validate({
        sub: 'missing',
        email: 'admin@example.com',
        role: USER_ROLES.ADMIN,
        actor: TOKEN_ACTORS.ADMIN,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    findByIdMock.mockResolvedValueOnce(makeAdmin({ status: AdminStatus.SUSPENDED }));
    await expect(
      strategy.validate({
        sub: 'admin-1',
        email: 'admin@example.com',
        role: USER_ROLES.ADMIN,
        actor: TOKEN_ACTORS.ADMIN,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('token issuer actor claims', () => {
  const password = 'secret-pass';
  let passwordHash: string;

  beforeAll(async () => {
    passwordHash = await bcrypt.hash(password, 4);
  });

  it('signs user tokens with actor USER', async () => {
    const signMock = vi.fn().mockReturnValue('signed-token');
    const usersService = {
      findByEmail: vi.fn().mockResolvedValue(
        makeUser({ passwordHash, password_hash: passwordHash }),
      ),
    } as unknown as UsersService;
    const service = new AuthService(
      usersService,
      { sign: signMock } as unknown as JwtService,
      {} as unknown as MailService,
      {} as unknown as IOtpRepository,
      {
        issueRefreshToken: vi.fn().mockResolvedValue({
          token: 'refresh-token-1',
          expiresAt: new Date(Date.now() + 60_000),
        }),
      } as unknown as RefreshTokenService,
      {} as unknown as SettingsService,
    );

    const result = await service.login({
      email: 'student@example.com',
      password,
    });

    expect(result.tokenResponse.access_token).toBe('signed-token');
    expect(signMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sub: 'user-1',
        email: 'student@example.com',
        role: USER_ROLES.STUDENT,
        actor: TOKEN_ACTORS.USER,
        tokenType: TOKEN_TYPES.ACCESS,
      }),
    );
  });

  it('signs admin tokens with actor ADMIN', async () => {
    const signMock = vi.fn().mockReturnValue('admin-token');
    const adminRepository = {
      findByEmail: vi.fn().mockResolvedValue(
        makeAdmin({ passwordHash }),
      ),
    } as unknown as IAdminRepository;
    const service = new AdminAuthService(
      adminRepository,
      { sign: signMock } as unknown as JwtService,
      {} as unknown as MailService,
    );

    const result = await service.login({
      email: 'admin@example.com',
      password,
    });

    expect(result.access_token).toBe('admin-token');
    expect(signMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sub: 'admin-1',
        email: 'admin@example.com',
        role: AdminRole.ADMIN,
        actor: TOKEN_ACTORS.ADMIN,
      }),
    );
  });
});
