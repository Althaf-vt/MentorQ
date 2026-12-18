import type { UserRole, UserStatus } from './auth.types'

export interface PlatformSettings {
  allowStudentRegistration: boolean;
  allowMentorRegistration: boolean;
  platformName: string;
  platformDescription: string;
  logoUrl: string;
}

export interface UpdatePlatformSettingsRequest {
  allowStudentRegistration?: boolean;
  allowMentorRegistration?: boolean;
  platformName?: string;
  platformDescription?: string;
  logoUrl?: string;
}

export interface AdminMetrics {
  students: {
    total: number;
    suspended: number;
    active: number;
  };
  mentors: {
    total: number;
    suspended: number;
    active: number;
  };
  sessions: {
    total: number;
  };
  tickets: {
    pending: number;
  };
}

export interface AdminUserListItem {
  id: string
  fullName: string
  email: string
  role: UserRole
  status: UserStatus
  isVerified: boolean
  createdAt?: string
  isOnline: boolean
}

export interface AdminUserListResponse {
  data: AdminUserListItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface AdminUserListParams {
  page?: number
  limit?: number
  role?: UserRole
}

export interface UpdateUserStatusRequest {
  status: UserStatus
}

export interface UpdateUserStatusArgs extends UpdateUserStatusRequest {
  id: string
}

export interface AdminUserStatusResponse {
  id: string
  fullName: string
  email: string
  role: UserRole
  status: UserStatus
}
