import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ExecutionContext } from '@nestjs/common';
import type { Socket } from 'socket.io';
import {
  WsJwtGuard,
  extractSocketAuthToken,
} from '../src/modules/sessions/gateways/guards/ws-jwt.guard.js';
import type { AuthService } from '../src/modules/auth/services/auth.service.js';
import { USER_ROLES } from '../src/common/constants/roles.constants.js';

const activeMentor = { id: 'mentor-1', role: USER_ROLES.MENTOR };

function makeContext(socket: Socket): ExecutionContext {
  return {
    switchToWs: () => ({
      getClient: () => socket,
    }),
  } as unknown as ExecutionContext;
}

function makeSocket(
  authToken: string | undefined,
  authorization?: string,
): Socket {
  return {
    handshake: {
      auth: { token: authToken },
      headers: { authorization },
    },
    data: {},
  } as unknown as Socket;
}

describe('WsJwtGuard', () => {
  const authService = { validateToken: vi.fn() };
  let guard: WsJwtGuard;

  beforeEach(() => {
    vi.clearAllMocks();
    guard = new WsJwtGuard(authService as unknown as AuthService);
  });

  it('extracts Bearer tokens from auth and raw tokens from headers', () => {
    expect(extractSocketAuthToken(makeSocket('Bearer token-1'))).toBe('token-1');
    expect(extractSocketAuthToken(makeSocket(undefined, 'token-2'))).toBe('token-2');
    expect(extractSocketAuthToken(makeSocket(''))).toBeNull();
  });

  it('stores the validated user on client.data and allows the event', async () => {
    const socket = makeSocket('Bearer valid-token');
    authService.validateToken.mockResolvedValue(activeMentor);

    const result = await guard.canActivate(makeContext(socket));

    expect(result).toBe(true);
    expect(authService.validateToken).toHaveBeenCalledWith('valid-token');
    expect(socket.data.user).toBe(activeMentor);
  });

  it('rejects events without a token', async () => {
    const socket = makeSocket('');

    const result = await guard.canActivate(makeContext(socket));

    expect(result).toBe(false);
    expect(authService.validateToken).not.toHaveBeenCalled();
    expect(socket.data.user).toBeUndefined();
  });

  it('rejects events for invalid users or invalid roles', async () => {
    authService.validateToken.mockResolvedValue(null);
    const firstSocket = makeSocket('Bearer invalid-token');
    await expect(guard.canActivate(makeContext(firstSocket))).resolves.toBe(false);
    expect(firstSocket.data.user).toBeUndefined();

    authService.validateToken.mockResolvedValue({
      id: 'user-1',
      role: 'UNKNOWN_ROLE',
    });
    const secondSocket = makeSocket('Bearer invalid-role-token');
    await expect(guard.canActivate(makeContext(secondSocket))).resolves.toBe(false);
    expect(secondSocket.data.user).toBeUndefined();
  });

  it('rejects events when token validation throws', async () => {
    const socket = makeSocket('Bearer error-token');
    authService.validateToken.mockRejectedValue(new Error('db failure'));

    await expect(guard.canActivate(makeContext(socket))).resolves.toBe(false);
  });
});
