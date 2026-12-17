import { SetMetadata, type CustomDecorator } from '@nestjs/common';
import { ROLES_METADATA_KEY, type UserRoleType } from '../constants/roles.constants.js';

export const Roles = (...roles: UserRoleType[]): CustomDecorator<string> =>
  SetMetadata(ROLES_METADATA_KEY, roles);
