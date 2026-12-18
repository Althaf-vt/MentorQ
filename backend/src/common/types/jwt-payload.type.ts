import type {
  TokenActor,
  UserRoleType,
} from '../constants/roles.constants.js';
import type { TokenType } from '../constants/token.constants.js';

export interface TokenPayload {
  sub: string;
  email: string;
  role: UserRoleType;
  actor?: TokenActor;
  tokenType?: TokenType;
  tokenVersion?: number;
  iat?: number;
  exp?: number;
}
