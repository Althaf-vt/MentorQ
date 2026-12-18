import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UsersService } from '../src/modules/users/services/users.service.js';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { IUsersRepository } from '../src/modules/users/repositories/users.repository.interface.js';
import type { AvatarStorageService } from '../src/modules/users/services/avatar-storage.service.js';
import type { MentorProfilesService } from '../src/modules/mentor-profiles/services/mentor-profiles.service.js';
import type { MentorProfileModel } from '../src/modules/mentor-profiles/types/mentor-profile.type.js';
import type { UserModel } from '../src/modules/users/types/user.type.js';
import { ErrorCode } from '../src/common/exceptions/app.exception.js';
import { USER_ROLES } from '../src/common/constants/roles.constants.js';
import { USER_STATUS } from '../src/common/constants/user-status.constants.js';
import { USER_ERROR_MESSAGES } from '../src/modules/users/constants/users.constants.js';
import {
  USER_EVENTS,
  UserStatusChangedEvent,
} from '../src/modules/users/events/user.events.js';

function makeUser(overrides: Partial<UserModel> = {}): UserModel {
  return {
    id: 'user-1',
    _id: 'user-1',
    fullName: 'Test User',
    full_name: 'Test User',
    email: 'test@example.com',
    passwordHash: 'hash',
    password_hash: 'hash',
    role: USER_ROLES.STUDENT,
    status: USER_STATUS.ACTIVE,
    isVerified: true,
    is_verified: true,
    isOnline: false,
    favoriteMentors: [],
    ...overrides,
  };
}

function makeProfile(
  overrides: Partial<MentorProfileModel> = {},
): MentorProfileModel {
  return {
    id: 'profile-1',
    userId: 'mentor-1',
    expertiseTags: ['React'],
    dailyAvailableMinutes: 120,
    remainingMinutesToday: 120,
    isOnline: true,
    ratingAvg: 4.8,
    operatingHours: {
      start: '09:00',
      end: '18:00',
      timezone: 'Asia/Kolkata',
    },
    ...overrides,
  };
}

describe('UsersService favorites', () => {
  const repository = {
    create: vi.fn(),
    findById: vi.fn(),
    findByEmail: vi.fn(),
    findByIdPopulated: vi.fn(),
    updateProfile: vi.fn(),
    updateAvatarUrl: vi.fn(),
    updateStatus: vi.fn(),
    updateOnlineStatus: vi.fn(),
    verify: vi.fn(),
    addFavoriteMentor: vi.fn(),
    removeFavoriteMentor: vi.fn(),
    countDocuments: vi.fn(),
    findPaginated: vi.fn(),
    findMentors: vi.fn(),
  };
  const mentorProfilesService = { findByUserIds: vi.fn() };
  const eventEmitter = { emit: vi.fn() };
  let service: UsersService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new UsersService(
      repository as unknown as IUsersRepository,
      { deleteAvatarFile: vi.fn() } as unknown as AvatarStorageService,
      mentorProfilesService as unknown as MentorProfilesService,
      eventEmitter as unknown as EventEmitter2,
    );
  });

  it('returns populated favorite mentors with camelCase profiles', async () => {
    const mentor = makeUser({
      id: 'mentor-1',
      _id: 'mentor-1',
      fullName: 'Mentor One',
      full_name: 'Mentor One',
      email: 'mentor1@example.com',
      role: USER_ROLES.MENTOR,
    });
    const profile = makeProfile({ userId: 'mentor-1' });
    repository.findByIdPopulated.mockResolvedValue(
      makeUser({ favoriteMentors: [mentor, 'stale-favorite-id'] }),
    );
    mentorProfilesService.findByUserIds.mockResolvedValue([profile]);

    const favorites = await service.getFavoriteMentors('user-1');

    expect(repository.findByIdPopulated).toHaveBeenCalledWith(
      'user-1',
      'favorite_mentors',
    );
    expect(mentorProfilesService.findByUserIds).toHaveBeenCalledWith([
      'mentor-1',
    ]);
    expect(favorites).toEqual([
      expect.objectContaining({
        id: 'mentor-1',
        fullName: 'Mentor One',
        email: 'mentor1@example.com',
        role: USER_ROLES.MENTOR,
        mentorProfile: expect.objectContaining({
          userId: 'mentor-1',
          expertiseTags: ['React'],
          ratingAvg: 4.8,
        }),
      }),
    ]);
  });

  it('rejects unknown users when listing favorites', async () => {
    repository.findByIdPopulated.mockResolvedValue(null);

    await expect(
      service.getFavoriteMentors('missing-user'),
    ).rejects.toMatchObject({
      code: ErrorCode.USER_NOT_FOUND,
      message: USER_ERROR_MESSAGES.NOT_FOUND,
    });
    expect(mentorProfilesService.findByUserIds).not.toHaveBeenCalled();
  });

  it('adds favorites only for existing mentor accounts', async () => {
    const mentor = makeUser({ id: 'mentor-1', role: USER_ROLES.MENTOR });
    const updatedUser = makeUser({ favoriteMentors: [mentor] });
    repository.findById.mockResolvedValue(mentor);
    repository.addFavoriteMentor.mockResolvedValue(updatedUser);

    const result = await service.addFavorite('user-1', 'mentor-1');

    expect(result).toBe(updatedUser);
    expect(repository.addFavoriteMentor).toHaveBeenCalledWith(
      'user-1',
      'mentor-1',
    );
  });

  it('rejects missing, malformed, or non-mentor favorite targets', async () => {
    repository.findById.mockResolvedValue(null);
    await expect(
      service.addFavorite('user-1', 'not-an-object-id'),
    ).rejects.toMatchObject({
      code: ErrorCode.USER_NOT_FOUND,
      message: USER_ERROR_MESSAGES.MENTOR_NOT_FOUND,
    });

    repository.findById.mockResolvedValue(
      makeUser({ id: 'student-2', role: USER_ROLES.STUDENT }),
    );
    await expect(
      service.addFavorite('user-1', 'student-2'),
    ).rejects.toMatchObject({
      code: ErrorCode.USER_NOT_FOUND,
      message: USER_ERROR_MESSAGES.MENTOR_NOT_FOUND,
    });
    expect(repository.addFavoriteMentor).not.toHaveBeenCalled();
  });

  it('returns user not found when the favorite write misses the user', async () => {
    repository.findById.mockResolvedValue(
      makeUser({ id: 'mentor-1', role: USER_ROLES.MENTOR }),
    );
    repository.addFavoriteMentor.mockResolvedValue(null);

    await expect(
      service.addFavorite('missing-user', 'mentor-1'),
    ).rejects.toMatchObject({
      code: ErrorCode.USER_NOT_FOUND,
      message: USER_ERROR_MESSAGES.NOT_FOUND,
    });
  });

  it('removes favorites only for existing mentor accounts', async () => {
    const mentor = makeUser({ id: 'mentor-1', role: USER_ROLES.MENTOR });
    const updatedUser = makeUser();
    repository.findById.mockResolvedValue(mentor);
    repository.removeFavoriteMentor.mockResolvedValue(updatedUser);

    const result = await service.removeFavorite('user-1', 'mentor-1');

    expect(result).toBe(updatedUser);
    expect(repository.removeFavoriteMentor).toHaveBeenCalledWith(
      'user-1',
      'mentor-1',
    );

    repository.findById.mockResolvedValue(null);
    await expect(
      service.removeFavorite('user-1', 'missing-mentor'),
    ).rejects.toMatchObject({
      code: ErrorCode.USER_NOT_FOUND,
      message: USER_ERROR_MESSAGES.MENTOR_NOT_FOUND,
    });
  });

  it('emits a status-changed event after status updates', async () => {
    repository.updateStatus.mockResolvedValue(
      makeUser({ status: USER_STATUS.SUSPENDED }),
    );

    const result = await service.updateUserStatus(
      'user-1',
      USER_STATUS.SUSPENDED,
    );

    expect(result.status).toBe(USER_STATUS.SUSPENDED);
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      USER_EVENTS.STATUS_CHANGED,
      expect.any(UserStatusChangedEvent),
    );
    const event = eventEmitter.emit.mock.calls[0][1] as UserStatusChangedEvent;
    expect(event.userId).toBe('user-1');
    expect(event.status).toBe(USER_STATUS.SUSPENDED);
  });
});
