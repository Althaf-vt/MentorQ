export type UserRole = 'STUDENT' | 'MENTOR' | 'ADMIN'
export type UserStatus = 'ACTIVE' | 'SUSPENDED' | 'BANNED'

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
