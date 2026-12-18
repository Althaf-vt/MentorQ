import { USER_ROLES } from '../../../common/constants/roles.constants.js';

const OTP_EXPIRY_MINUTES = 10;
const OTP_LENGTH = 6;
const PASSWORD_MIN_LENGTH = 6;

export const AUTH_CONFIG = {
  BCRYPT_SALT_ROUNDS: 10,
  OTP_EXPIRY_MINUTES,
  OTP_EXPIRY_MS: OTP_EXPIRY_MINUTES * 60 * 1000,
  OTP_LENGTH,
  OTP_CODE_MIN: 100000,
  OTP_CODE_MAX: 999999,
  OTP_PATTERN: /^\d+$/,
  PASSWORD_MIN_LENGTH,
  PASSWORD_RESET_TOKEN_TTL: '15m',
  ACCESS_TOKEN_TTL: '15m',
  REFRESH_TOKEN_TTL_MS: 7 * 24 * 60 * 60 * 1000,
  REFRESH_TOKEN_BYTES: 32,
  REFRESH_TOKEN_HASH_ALGORITHM: 'sha256',
  REFRESH_TOKEN_COOKIE_NAME: 'mentorq_refresh_token',
  REFRESH_TOKEN_COOKIE_PATH: '/api/v1/auth',
  REFRESH_TOKEN_COOKIE_SAME_SITE: 'lax',
  PRODUCTION_ENV: 'production',
  OAUTH_PASSWORD_PLACEHOLDER: 'OAUTH_USER',
  DEFAULT_FRONTEND_URL: 'http://localhost:5180',
  LOGIN_ROUTES: {
    MENTOR: '/mentor/login',
    STUDENT: '/login',
  },
} as const;

export const OTP_PURPOSES = {
  EMAIL_VERIFY: 'EMAIL_VERIFY',
  PASSWORD_RESET: 'PASSWORD_RESET',
} as const;

export type OtpPurpose = (typeof OTP_PURPOSES)[keyof typeof OTP_PURPOSES];

export const SELF_REGISTERABLE_ROLES = [
  USER_ROLES.STUDENT,
  USER_ROLES.MENTOR,
] as const;

export const TOKEN_INTENTS = {
  PASSWORD_RESET: 'PASSWORD_RESET',
} as const;

export type TokenIntent = (typeof TOKEN_INTENTS)[keyof typeof TOKEN_INTENTS];

export const AUTH_EMAIL_TEMPLATES = {
  VERIFICATION_SUBJECT: 'Your MentorQ Verification Code',
  PASSWORD_RESET_SUBJECT: 'Reset your MentorQ password',
  VERIFICATION_TEXT: (otp: string, expiryMinutes: number): string =>
    `Your OTP is: ${otp}. It expires in ${expiryMinutes} minutes.`,
  VERIFICATION_HTML: (otp: string, expiryMinutes: number): string =>
    `<b>Your OTP is: ${otp}</b><p>It expires in ${expiryMinutes} minutes.</p>`,
  PASSWORD_RESET_TEXT: (otp: string, expiryMinutes: number): string =>
    `Your password reset code is: ${otp}. It expires in ${expiryMinutes} minutes.`,
  PASSWORD_RESET_HTML: (otp: string, expiryMinutes: number): string =>
    `<b>Your password reset code is: ${otp}</b><p>It expires in ${expiryMinutes} minutes.</p>`,
} as const;

export const AUTH_MESSAGES = {
  REGISTRATION_SUCCESS: 'Registration successful. OTP sent to email.',
  OTP_SENT: 'OTP sent successfully',
  OTP_VERIFIED: 'OTP verified successfully',
  LOGGED_OUT: 'Logged out successfully',
  PASSWORD_RESET_OTP_SENT:
    'If an account with that email exists, a password reset code has been sent.',
  PASSWORD_RESET_OTP_VERIFIED: 'Reset code verified successfully.',
  PASSWORD_RESET_SUCCESS: 'Password reset successfully.',
} as const;

export const AUTH_VALIDATION_MESSAGES = {
  VALID_EMAIL_REQUIRED: 'A valid email address is required.',
  FULL_NAME_REQUIRED: 'Full name is required.',
  OTP_REQUIRED: 'OTP is required.',
  OTP_LENGTH: `OTP must be ${OTP_LENGTH} digits.`,
  OTP_PATTERN: 'OTP must contain only digits.',
  RESET_TOKEN_REQUIRED: 'Reset token is required.',
  NEW_PASSWORD_REQUIRED: 'New password is required.',
  PASSWORD_REQUIRED: 'Password is required.',
  PASSWORD_TOO_SHORT: `Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`,
  ROLE_INVALID: 'Role must be either STUDENT or MENTOR.',
} as const;

export const AUTH_ERROR_MESSAGES = {
  EMAIL_ALREADY_EXISTS: 'Email already registered',
  INVALID_CREDENTIALS: 'Invalid credentials',
  MENTOR_NOT_ACCESSED: 'Mentor profile not accessed',
  USER_NOT_FOUND: 'User not found',
  INVALID_ROLE: 'Invalid role specified',
  EMAIL_NOT_VERIFIED:
    'Please verify your email before logging in. A new verification code has been sent.',
  INVALID_OR_EXPIRED_OTP: 'Invalid or expired OTP',
  ACCOUNT_SUSPENDED: 'Account is suspended',
  INVALID_REFRESH_TOKEN: 'Invalid or expired refresh token',
  INVALID_OR_EXPIRED_RESET_TOKEN: 'Invalid or expired reset token',
  STUDENT_REGISTRATION_DISABLED: 'Student registration is currently disabled.',
  MENTOR_REGISTRATION_DISABLED: 'Mentor registration is currently disabled.',
} as const;
