import type {
  TokenActor,
  UserRoleType,
} from '../constants/roles.constants.js';

export interface TokenPayload {
  sub: string;
  email: string;
  role: UserRoleType;
  actor?: TokenActor;
  iat?: number;
  exp?: number;
}
