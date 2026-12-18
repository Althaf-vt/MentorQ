export const PLATFORM_SETTINGS_CONFIG = {
  PLATFORM_NAME_MIN_LENGTH: 2,
  PLATFORM_NAME_MAX_LENGTH: 50,
  PLATFORM_DESCRIPTION_MAX_LENGTH: 200,
  LOGO_URL_MAX_LENGTH: 2048,
  LOGO_URL_PATTERN: /^(?:\/(?!\/)\S+|https?:\/\/\S+)$/,
} as const;

export const PLATFORM_SETTINGS_ERROR_MESSAGES = {
  SETTINGS_NOT_FOUND: 'Platform settings not found',
} as const;

export const PLATFORM_SETTINGS_VALIDATION_MESSAGES = {
  PLATFORM_NAME_TOO_SHORT: `Platform name must be at least ${PLATFORM_SETTINGS_CONFIG.PLATFORM_NAME_MIN_LENGTH} characters long.`,
  PLATFORM_NAME_TOO_LONG: `Platform name must be at most ${PLATFORM_SETTINGS_CONFIG.PLATFORM_NAME_MAX_LENGTH} characters long.`,
  PLATFORM_DESCRIPTION_TOO_LONG: `Platform description must be at most ${PLATFORM_SETTINGS_CONFIG.PLATFORM_DESCRIPTION_MAX_LENGTH} characters long.`,
  LOGO_URL_TOO_LONG: `Logo URL must be at most ${PLATFORM_SETTINGS_CONFIG.LOGO_URL_MAX_LENGTH} characters long.`,
  LOGO_URL_INVALID:
    'Logo URL must be a relative path starting with / or an http(s) URL.',
} as const;
