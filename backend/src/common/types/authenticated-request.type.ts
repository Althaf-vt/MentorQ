import { Request } from 'express';
import type { TokenActor, UserRoleType } from '../constants/roles.constants.js';

export interface ActorContext {
  id: string;
  role: UserRoleType;
}

export interface AuthenticatedUser extends ActorContext {
  email: string;
  actor?: TokenActor;
  _id?: string;
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}
