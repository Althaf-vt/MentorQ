export const CHAT_CONSTANTS = {
  MESSAGE_MAX_LENGTH: 2000,
  CLIENT_MESSAGE_ID_MAX_LENGTH: 64,
} as const;

export const CHAT_ERROR_MESSAGES = {
  MESSAGE_EMPTY: 'Message text cannot be empty.',
  MESSAGE_TOO_LONG: `Message text cannot exceed ${CHAT_CONSTANTS.MESSAGE_MAX_LENGTH} characters.`,
  CLIENT_MESSAGE_ID_TOO_LONG: `Client message ID cannot exceed ${CHAT_CONSTANTS.CLIENT_MESSAGE_ID_MAX_LENGTH} characters.`,
} as const;
