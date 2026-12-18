import type { UserStatusType } from '../../../common/constants/user-status.constants.js';

export class UserStatusChangedEvent {
  constructor(
    public readonly userId: string,
    public readonly status: UserStatusType,
  ) {}
}

export const USER_EVENTS = {
  STATUS_CHANGED: 'user.status_changed',
} as const;
