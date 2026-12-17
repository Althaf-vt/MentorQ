import { Request } from 'express';
import type { TokenActor, UserRoleType } from '../constants/roles.constants.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRoleType;
  actor?: TokenActor;
  _id?: string;
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}
