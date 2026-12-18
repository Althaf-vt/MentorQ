import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createHash } from 'crypto';
import { RefreshTokenService } from '../src/modules/auth/services/refresh-token.service.js';
import { ErrorCode } from '../src/common/exceptions/app.exception.js';
import { AUTH_CONFIG } from '../src/modules/auth/constants/auth.constants.js';
import type { IRefreshTokenRepository } from '../src/modules/auth/repositories/refresh-token.repository.interface.js';
import type {
  CreateRefreshTokenInput,
  RefreshTokenModel,
} from '../src/modules/auth/types/refresh-token.type.js';

const hashOf = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

function makeStoredToken(
  overrides: Partial<RefreshTokenModel> = {},
): RefreshTokenModel {
  return {
    id: 'token-1',
    userId: 'user-1',
    tokenHash: hashOf('raw-token'),
    expiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  };
}

describe('RefreshTokenService', () => {
  const createMock = vi.fn();
  const findByTokenHashMock = vi.fn();
  const markAsRotatedMock = vi.fn();
  const revokeAllForUserMock = vi.fn();
  let service: RefreshTokenService;

  beforeEach(() => {
    vi.clearAllMocks();
    const repository = {
      create: createMock,
      findByTokenHash: findByTokenHashMock,
      markAsRotated: markAsRotatedMock,
      revokeAllForUser: revokeAllForUserMock,
    } as unknown as IRefreshTokenRepository;
    service = new RefreshTokenService(repository);
  });

  it('issues an opaque refresh token storing only its hash and expiry', async () => {
    const before = Date.now();
    const result = await service.issueRefreshToken('user-1');
    const stored = createMock.mock.calls[0][0] as CreateRefreshTokenInput;

    expect(result.token).toMatch(/^[a-f0-9]{64}$/);
    expect(stored.userId).toBe('user-1');
    expect(stored.tokenHash).toBe(hashOf(result.token));
    expect(stored.tokenHash).not.toBe(result.token);
    expect(stored.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + AUTH_CONFIG.REFRESH_TOKEN_TTL_MS,
    );
    expect(stored.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + AUTH_CONFIG.REFRESH_TOKEN_TTL_MS,
    );
  });

  it('rotates a usable token, revoking the old record and storing the replacement', async () => {
    findByTokenHashMock.mockResolvedValue(makeStoredToken());
    markAsRotatedMock.mockResolvedValue(true);

    const result = await service.rotateRefreshToken('raw-token');

    expect(findByTokenHashMock).toHaveBeenCalledWith(hashOf('raw-token'));
    expect(result.userId).toBe('user-1');
    expect(result.token).not.toBe('raw-token');
    expect(markAsRotatedMock).toHaveBeenCalledWith(
      'token-1',
      hashOf(result.token),
      expect.any(Date),
    );
    expect(createMock).toHaveBeenCalledWith({
      userId: 'user-1',
      tokenHash: hashOf(result.token),
      expiresAt: result.expiresAt,
    });
  });

  it('rejects unknown, revoked, and expired refresh tokens', async () => {
    findByTokenHashMock.mockResolvedValueOnce(null);
    await expect(service.rotateRefreshToken('missing')).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });

    findByTokenHashMock.mockResolvedValueOnce(
      makeStoredToken({ revokedAt: new Date() }),
    );
    await expect(
      service.rotateRefreshToken('raw-token'),
    ).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });

    findByTokenHashMock.mockResolvedValueOnce(
      makeStoredToken({ expiresAt: new Date(Date.now() - 1) }),
    );
    await expect(
      service.rotateRefreshToken('raw-token'),
    ).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });

    expect(markAsRotatedMock).not.toHaveBeenCalled();
    expect(createMock).not.toHaveBeenCalled();
  });

  it('rejects rotation when another request already rotated the token', async () => {
    findByTokenHashMock.mockResolvedValue(makeStoredToken());
    markAsRotatedMock.mockResolvedValue(false);

    await expect(
      service.rotateRefreshToken('raw-token'),
    ).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    expect(createMock).not.toHaveBeenCalled();
  });

  it('resolves the token owner for status checks', async () => {
    findByTokenHashMock.mockResolvedValueOnce(makeStoredToken());
    await expect(service.resolveTokenOwnerId('raw-token')).resolves.toBe(
      'user-1',
    );
    expect(findByTokenHashMock).toHaveBeenCalledWith(hashOf('raw-token'));

    findByTokenHashMock.mockResolvedValueOnce(null);
    await expect(service.resolveTokenOwnerId('missing')).resolves.toBeNull();
  });

  it('revokes all tokens for a user', async () => {
    await service.revokeAllRefreshTokens('user-1');
    expect(revokeAllForUserMock).toHaveBeenCalledWith(
      'user-1',
      expect.any(Date),
    );
  });
});
