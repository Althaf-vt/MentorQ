import { TOKEN_ACTORS } from '../../../common/constants/roles.constants.js';
import { TOKEN_TYPES } from '../../../common/constants/token.constants.js';
import type { TokenPayload } from '../../../common/types/jwt-payload.type.js';
import type { UserModel } from '../../users/types/user.type.js';

export class TokenValidityPolicy {
  static isUserAccessToken(payload: TokenPayload): boolean {
    if (payload.tokenType !== TOKEN_TYPES.ACCESS) {
      return false;
    }
    return payload.actor === undefined || payload.actor === TOKEN_ACTORS.USER;
  }

  static isVersionCurrent(tokenVersion: number | undefined, user: UserModel): boolean {
    return (tokenVersion ?? 0) === (user.tokenVersion ?? 0);
  }
}
