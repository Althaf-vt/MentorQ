import { IsEnum, IsNotEmpty } from 'class-validator';
import {
  USER_STATUS,
  type UserStatusType,
} from '../../../common/constants/user-status.constants.js';
import { ADMIN_VALIDATION_MESSAGES } from '../constants/admin.constants.js';

export class UpdateUserStatusDto {
  @IsEnum(USER_STATUS, { message: ADMIN_VALIDATION_MESSAGES.INVALID_USER_STATUS })
  @IsNotEmpty()
  status: UserStatusType;
}
