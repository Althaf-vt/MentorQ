import { Request } from 'express';
import type { UserRoleType } from '../constants/roles.constants.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRoleType;
  _id?: string;
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}
