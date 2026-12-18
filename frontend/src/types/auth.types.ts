export type UserRole = 'STUDENT' | 'MENTOR' | 'ADMIN'
export type UserStatus = 'ACTIVE' | 'SUSPENDED' | 'BANNED'
export type AuthPortalRole = 'STUDENT' | 'MENTOR'
export type AuthModalMode = 'student' | 'mentor' | 'register' | 'forgot-password'
export type OtpVerificationMode = 'verify' | 'reset'

export interface AuthOtpRequest {
  email: string
  mode: OtpVerificationMode
  expectedRole?: AuthPortalRole
}

export interface SocialLinks {
  linkedin?: string
  github?: string
}

export interface User {
  id: string
  fullName: string
  email: string
  role: UserRole
  avatarUrl?: string
  headline?: string
  bio?: string
  timezone?: string
  socialLinks?: SocialLinks
  favoriteMentors?: string[]
  isOnline?: boolean
}

export interface AuthState {
  token: string | null
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  // Per-role session state
  studentToken: string | null
  studentUser: User | null
  mentorToken: string | null
  mentorUser: User | null
  adminToken: string | null
  adminUser: User | null
}

export interface LoginRequest {
  email: string
  password: string
  expectedRole?: UserRole
}

export interface RegisterRequest {
  fullName: string
  email: string
  password: string
  role: UserRole
}

export interface AuthResponse {
  access_token: string
  user: User
}

export interface AuthMessageResponse {
  message: string
}

export interface ForgotPasswordRequest {
  email: string
}

export interface VerifyResetOtpRequest {
  email: string
  otp: string
}

export interface VerifyResetOtpResponse {
  message: string
  resetToken: string
}

export interface ResetPasswordRequest {
  resetToken: string
  newPassword: string
}

export interface AuthLoginCredentials {
  email: string
  password: string
}

export type AuthLoginResult =
  | { ok: true; redirectTo: string }
  | { ok: false; message: string; requiresVerification?: boolean }

export type AuthActionResult =
  | { ok: true; message: string }
  | { ok: false; message: string }

export interface VerifyOtpRequest {
  email: string
  otp: string
  expectedRole?: AuthPortalRole
}

export type VerifyOtpResult =
  | { ok: true; redirectTo: string | null }
  | { ok: false; message: string }

export type VerifyResetOtpResult =
  | { ok: true; message: string; resetToken: string }
  | { ok: false; message: string }

export interface ReauthExtraOptions {
  _retry?: boolean
}

export interface MentorOperatingHours {
  start: string
  end: string
  timezone: string
}

export interface MentorProfile {
  id: string
  userId: string
  expertiseTags: string[]
  dailyAvailableMinutes: number
  remainingMinutesToday: number
  isOnline: boolean
  ratingAvg: number
  operatingHours: MentorOperatingHours
  createdAt?: string
  updatedAt?: string
}

export interface MentorDirectoryEntry {
  id: string
  fullName: string
  email: string
  role: UserRole
  status: UserStatus
  isVerified: boolean
  avatarUrl?: string
  socialLinks?: SocialLinks
  isOnline: boolean
  mentorProfile: MentorProfile | null
}

export interface UpdateMentorProfileRequest {
  isOnline?: boolean
  dailyAvailability: number
  operatingHours: {
    startTime: string
    endTime: string
    timezone?: string
  }
  expertiseTags?: string[]
}
