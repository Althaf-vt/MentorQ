import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { RefreshTokenService } from '../services/refresh-token.service.js';
import { AccountStatusPolicy } from '../policies/account-status.policy.js';
import {
  USER_EVENTS,
  UserStatusChangedEvent,
} from '../../users/events/user.events.js';

@Injectable()
export class UserStatusListener {
  constructor(private readonly refreshTokenService: RefreshTokenService) {}

  @OnEvent(USER_EVENTS.STATUS_CHANGED)
  async handleStatusChanged(event: UserStatusChangedEvent): Promise<void> {
    if (!AccountStatusPolicy.isActive(event.status)) {
      await this.refreshTokenService.revokeAllRefreshTokens(event.userId);
    }
  }
}
