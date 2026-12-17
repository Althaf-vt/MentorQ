import { describe, it, expect, vi, beforeEach } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MentorProfilesService } from '../src/modules/mentor-profiles/services/mentor-profiles.service.js';
import type { IMentorProfilesRepository } from '../src/modules/mentor-profiles/repositories/mentor-profiles.repository.interface.js';
import { MENTOR_PROFILE_DEFAULTS } from '../src/modules/mentor-profiles/constants/mentor-profiles.constants.js';
import { UpdateMentorConfigDto } from '../src/modules/mentor-profiles/dto/update-mentor-config.dto.js';

describe('MentorProfilesService', () => {
  const findByUserIdMock = vi.fn();
  const upsertProfileMock = vi.fn();
  let service: MentorProfilesService;

  beforeEach(() => {
    vi.clearAllMocks();
    const repository = {
      create: vi.fn(),
      findByUserId: findByUserIdMock,
      findByUserIds: vi.fn(),
      upsertProfile: upsertProfileMock,
      updateRating: vi.fn(),
      findAllOnline: vi.fn(),
    } as unknown as IMentorProfilesRepository;
    service = new MentorProfilesService(repository);
  });

  it('persists the submitted operating-hours timezone', async () => {
    await service.updateProfile('user-1', {
      operatingHours: { startTime: '10:00', endTime: '19:00', timezone: 'America/New_York' },
      dailyAvailability: 120,
    });

    expect(upsertProfileMock).toHaveBeenCalledWith(
      'user-1',
      {
        dailyAvailableMinutes: 120,
        operatingHours: { start: '10:00', end: '19:00', timezone: 'America/New_York' },
      },
      {
        userId: 'user-1',
        expertiseTags: [],
        dailyAvailableMinutes: 120,
        remainingMinutesToday: MENTOR_PROFILE_DEFAULTS.REMAINING_MINUTES_TODAY,
        isOnline: MENTOR_PROFILE_DEFAULTS.IS_ONLINE,
        ratingAvg: MENTOR_PROFILE_DEFAULTS.RATING_AVG,
        operatingHours: { start: '10:00', end: '19:00', timezone: 'America/New_York' },
      },
    );
  });

  it('falls back to the default timezone when none is submitted', async () => {
    await service.updateProfile('user-1', {
      operatingHours: { startTime: '09:00', endTime: '18:00' },
      dailyAvailability: 60,
    });

    const updateInput = upsertProfileMock.mock.calls[0][1] as {
      operatingHours: { start: string; end: string; timezone: string };
    };
    expect(updateInput.operatingHours.timezone).toBe(
      MENTOR_PROFILE_DEFAULTS.OPERATING_HOURS_TIMEZONE,
    );
  });

  it('returns HH:mm defaults for a mentor without a stored profile', async () => {
    findByUserIdMock.mockResolvedValue(null);

    const profile = await service.findByUserId('user-1');

    expect(profile.operatingHours).toEqual({
      start: '09:00',
      end: '18:00',
      timezone: MENTOR_PROFILE_DEFAULTS.OPERATING_HOURS_TIMEZONE,
    });
  });
});

describe('UpdateMentorConfigDto timezone validation', () => {
  it('accepts a valid IANA timezone', async () => {
    const dto = plainToInstance(UpdateMentorConfigDto, {
      operatingHours: { startTime: '09:00', endTime: '18:00', timezone: 'America/New_York' },
      dailyAvailability: 60,
    });

    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects an invalid timezone', async () => {
    const dto = plainToInstance(UpdateMentorConfigDto, {
      operatingHours: { startTime: '09:00', endTime: '18:00', timezone: 'Mars/Olympus' },
      dailyAvailability: 60,
    });

    expect((await validate(dto)).length).toBeGreaterThan(0);
  });

  it('rejects 12-hour operating-hour strings', async () => {
    const dto = plainToInstance(UpdateMentorConfigDto, {
      operatingHours: { startTime: '09:00 AM', endTime: '06:00 PM' },
      dailyAvailability: 60,
    });

    expect((await validate(dto)).length).toBeGreaterThan(0);
  });
});
