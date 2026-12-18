import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Socket } from 'socket.io';
import { isUserRoleType } from '../../../../common/constants/roles.constants.js';
import { AuthService } from '../../../auth/services/auth.service.js';

export function extractSocketAuthToken(client: Socket): string | null {
  const rawToken: unknown =
    client.handshake?.auth?.token ||
    client.handshake?.headers?.authorization;
  if (typeof rawToken !== 'string') return null;

  const token = rawToken.startsWith('Bearer ')
    ? rawToken.slice('Bearer '.length)
    : rawToken;
  const trimmed = token.trim();
  return trimmed.length > 0 ? trimmed : null;
}

@Injectable()
export class WsJwtGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const client = context.switchToWs().getClient<Socket>();
    const token = extractSocketAuthToken(client);
    if (!token) return false;

    try {
      const user = await this.authService.validateToken(token);
      if (!user || !isUserRoleType(user.role)) return false;

      client.data.user = user;
      return true;
    } catch {
      return false;
    }
  }
}
