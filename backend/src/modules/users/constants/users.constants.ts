export { USER_ROLES, type UserRoleType } from '../../../common/constants/roles.constants.js';

export const USER_STATUS = {
  ACTIVE: 'ACTIVE',
  SUSPENDED: 'SUSPENDED',
} as const;

export type UserStatusType = (typeof USER_STATUS)[keyof typeof USER_STATUS];

export const USER_ERROR_MESSAGES = {
  NOT_FOUND: 'User not found',
  INVALID_IMAGE_TYPE: 'Only JPEG, PNG, and WebP image files are allowed',
  NO_FILE_UPLOADED: 'No file uploaded',
} as const;

export const USER_POPULATE_FIELDS = {
  FAVORITE_MENTORS: 'favorite_mentors',
} as const;
