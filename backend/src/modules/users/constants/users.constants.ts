export { USER_ROLES, type UserRoleType } from '../../../common/constants/roles.constants.js';
export {
  USER_STATUS,
  type UserStatusType,
} from '../../../common/constants/user-status.constants.js';

export const USER_ERROR_MESSAGES = {
  NOT_FOUND: 'User not found',
  MENTOR_NOT_FOUND: 'Mentor not found',
  INVALID_IMAGE_TYPE: 'Only JPEG, PNG, and WebP image files are allowed',
  NO_FILE_UPLOADED: 'No file uploaded',
} as const;

export const USER_POPULATE_FIELDS = {
  FAVORITE_MENTORS: 'favorite_mentors',
} as const;
