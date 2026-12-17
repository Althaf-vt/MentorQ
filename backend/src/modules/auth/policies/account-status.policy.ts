import { AppException, ErrorCode } from '../../../common/exceptions/app.exception.js';
import { USER_STATUS } from '../../../common/constants/user-status.constants.js';
import { AUTH_ERROR_MESSAGES } from '../constants/auth.constants.js';

export class AccountStatusPolicy {
  static isActive(status: string): boolean {
    return status === USER_STATUS.ACTIVE;
  }

  static assertActive(status: string): void {
    if (!this.isActive(status)) {
      throw new AppException(
        ErrorCode.ACCOUNT_SUSPENDED,
        AUTH_ERROR_MESSAGES.ACCOUNT_SUSPENDED,
      );
    }
  }
}
