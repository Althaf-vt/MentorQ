import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UserStatusListener } from '../src/modules/auth/events/user-status.listener.js';
import type { RefreshTokenService } from '../src/modules/auth/services/refresh-token.service.js';
import { USER_STATUS } from '../src/common/constants/user-status.constants.js';
import { UserStatusChangedEvent } from '../src/modules/users/events/user.events.js';

describe('UserStatusListener', () => {
  const revokeAllRefreshTokens = vi.fn();
  const listener = new UserStatusListener({
    revokeAllRefreshTokens,
  } as unknown as RefreshTokenService);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('revokes all refresh tokens when the user becomes inactive', async () => {
    await listener.handleStatusChanged(
      new UserStatusChangedEvent('user-1', USER_STATUS.SUSPENDED),
    );

    expect(revokeAllRefreshTokens).toHaveBeenCalledWith('user-1');
  });

  it('keeps refresh tokens while the user stays active', async () => {
    await listener.handleStatusChanged(
      new UserStatusChangedEvent('user-1', USER_STATUS.ACTIVE),
    );

    expect(revokeAllRefreshTokens).not.toHaveBeenCalled();
  });
});
