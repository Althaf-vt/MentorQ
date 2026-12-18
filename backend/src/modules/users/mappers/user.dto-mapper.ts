import {
  UserModel,
  UserSummaryDto,
  UserResponseDto,
  UserStatusResponseDto,
  PaginatedUsersResponseDto,
  MentorDirectoryEntryDto,
} from '../types/user.type.js';
import { MentorProfileModel } from '../../mentor-profiles/types/mentor-profile.type.js';

export class UserDtoMapper {
  static toResponseDto(user: UserModel): UserResponseDto {
    return {
      id: user.id || user._id,
      fullName: user.fullName || user.full_name || '',
      email: user.email,
      role: user.role,
      status: user.status,
      isVerified: Boolean(user.isVerified ?? user.is_verified),
      avatarUrl: user.avatarUrl ?? user.avatar_url,
      bio: user.bio,
      socialLinks: user.socialLinks,
      isOnline: user.isOnline ?? false,
    };
  }

  static toSummaryDto(user: UserModel): UserSummaryDto {
    return {
      id: user.id || user._id,
      fullName: user.fullName || user.full_name || '',
      email: user.email,
      role: user.role,
      status: user.status,
      isVerified: Boolean(user.isVerified ?? user.is_verified),
      createdAt: user.createdAt,
      isOnline: user.isOnline ?? false,
    };
  }

  static toSummaryDtoList(users: UserModel[]): UserSummaryDto[] {
    return users.map((user) => this.toSummaryDto(user));
  }

  static toPaginatedSummaryResponseDto(
    users: UserModel[],
    total: number,
    page: number,
    limit: number,
  ): PaginatedUsersResponseDto {
    return {
      data: this.toSummaryDtoList(users),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static toStatusResponseDto(user: UserModel): UserStatusResponseDto {
    return {
      id: user.id || user._id,
      fullName: user.fullName || user.full_name || '',
      email: user.email,
      role: user.role,
      status: user.status,
    };
  }

  static toDirectoryEntry(
    user: UserModel,
    profile: MentorProfileModel | null,
  ): MentorDirectoryEntryDto {
    return {
      id: user.id || user._id,
      fullName: user.fullName || user.full_name || '',
      email: user.email,
      role: user.role,
      status: user.status,
      isVerified: Boolean(user.isVerified ?? user.is_verified),
      avatarUrl: user.avatarUrl ?? user.avatar_url,
      socialLinks: user.socialLinks,
      isOnline: user.isOnline ?? false,
      mentorProfile: profile,
    };
  }

  static toDirectoryList(
    mentors: UserModel[],
    profileMap: Map<string, MentorProfileModel>,
  ): MentorDirectoryEntryDto[] {
    return mentors.map((mentor) =>
      this.toDirectoryEntry(mentor, profileMap.get(mentor.id) || null),
    );
  }
}
