export { SESSION_STATUS, type SessionStatusType } from '../../../common/constants/session-status.constants.js';

export const SESSION_ENDED_BY_ROLE = {
  MENTOR: 'MENTOR',
  STUDENT: 'STUDENT',
} as const;

export type SessionEndedByRole =
  (typeof SESSION_ENDED_BY_ROLE)[keyof typeof SESSION_ENDED_BY_ROLE];

const MS_PER_MINUTE = 60 * 1000;

export const SESSION_CONFIG = {
  DEFAULT_ALLOCATED_MINUTES: 15,
  MS_PER_MINUTE,
  STALE_INACTIVITY_THRESHOLD_MS: 15 * MS_PER_MINUTE,
  ABANDONED_REASON: 'Automatically abandoned due to inactivity',
} as const;

export const SESSION_ERROR_MESSAGES = {
  NOT_FOUND: 'Session not found',
  NOT_PARTICIPANT: 'You are not a participant in this session.',
  NOT_ACTIVE: 'Session is not active.',
} as const;

export const SESSIONS_SOCKET_EVENTS = {
  RECEIVE_MESSAGE: 'receiveMessage',
  WEBRTC_SIGNAL: 'webrtc_signal',
} as const;

export const WEBRTC_SIGNAL_TYPES = {
  OFFER: 'offer',
  ANSWER: 'answer',
  CANDIDATE: 'candidate',
} as const;
