export const AUTH_CONFIG = {
  BCRYPT_SALT_ROUNDS: 10,
  OTP_EXPIRY_MS: 10 * 60 * 1000,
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

export const AUTH_MESSAGES = {
  REGISTRATION_SUCCESS: 'Registration successful. OTP sent to email.',
  OTP_SENT: 'OTP sent successfully',
  OTP_VERIFIED: 'OTP verified successfully',
  LOGGED_OUT: 'Logged out successfully',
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
} as const;
