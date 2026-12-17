export const ROLES_METADATA_KEY = 'roles';

export const TOKEN_ACTORS = {
  USER: 'USER',
  ADMIN: 'ADMIN',
} as const;

export type TokenActor = (typeof TOKEN_ACTORS)[keyof typeof TOKEN_ACTORS];

export const USER_ROLES = {
  STUDENT: 'STUDENT',
  MENTOR: 'MENTOR',
  ADMIN: 'ADMIN',
} as const;

export type UserRoleType = (typeof USER_ROLES)[keyof typeof USER_ROLES];
