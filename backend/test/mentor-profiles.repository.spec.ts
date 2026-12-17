import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Types } from 'mongoose';
import type { Model } from 'mongoose';
import { MentorProfilesRepository } from '../src/modules/mentor-profiles/repositories/mentor-profiles.repository.js';
import type { MentorProfileDocument } from '../src/modules/mentor-profiles/schemas/mentor-profile.schema.js';
import type { MentorProfileDefaults } from '../src/modules/mentor-profiles/types/mentor-profile.type.js';
import { DUPLICATE_KEY_ERROR_CODE } from '../src/modules/mentor-profiles/constants/mentor-profiles.constants.js';

function makeDoc(overrides: Record<string, unknown> = {}): MentorProfileDocument {
  return {
    _id: new Types.ObjectId(),
    user_id: new Types.ObjectId(),
    expertise_tags: [],
    daily_available_minutes: 90,
    remaining_minutes_today: 90,
    is_online: true,
    rating_avg: 0,
    operating_hours: { start: '09:00', end: '18:00', timezone: 'Asia/Kolkata' },
    ...overrides,
  } as unknown as MentorProfileDocument;
}

function makeDefaults(userId: string): MentorProfileDefaults {
  return {
    userId,
    expertiseTags: ['React'],
    dailyAvailableMinutes: 90,
    remainingMinutesToday: 90,
    isOnline: true,
    ratingAvg: 0,
    operatingHours: { start: '09:00', end: '18:00', timezone: 'Asia/Kolkata' },
  };
}

describe('MentorProfilesRepository.upsertProfile', () => {
  const userId = new Types.ObjectId().toString();
  const findOneMock = vi.fn();
  const findByIdAndUpdateMock = vi.fn();
  const findOneAndUpdateMock = vi.fn();
  const saveMock = vi.fn();
  let repository: MentorProfilesRepository;

  beforeEach(() => {
    vi.clearAllMocks();

    class FakeMentorProfileModel {
      private readonly payload: Record<string, unknown>;

      constructor(payload: Record<string, unknown>) {
        this.payload = payload;
      }

      save() {
        return saveMock(this.payload);
      }

      static findOne = findOneMock;
      static findByIdAndUpdate = findByIdAndUpdateMock;
      static findOneAndUpdate = findOneAndUpdateMock;
    }

    repository = new MentorProfilesRepository(
      FakeMentorProfileModel as unknown as Model<MentorProfileDocument>,
    );
  });

  it('creates a first-time profile without a $setOnInsert path conflict', async () => {
    findOneMock.mockReturnValue({ exec: vi.fn().mockResolvedValue(null) });
    saveMock.mockResolvedValue(makeDoc());

    const result = await repository.upsertProfile(
      userId,
      {
        isOnline: false,
        dailyAvailableMinutes: 120,
        operatingHours: { start: '10:00', end: '19:00', timezone: 'Asia/Kolkata' },
      },
      makeDefaults(userId),
    );

    expect(result?.id).toBeDefined();
    expect(saveMock).toHaveBeenCalledTimes(1);
    const payload = saveMock.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({
      is_online: false,
      daily_available_minutes: 120,
      remaining_minutes_today: 90,
      expertise_tags: ['React'],
      operating_hours: { start: '10:00', end: '19:00', timezone: 'Asia/Kolkata' },
    });
    expect(payload.user_id).toBeInstanceOf(Types.ObjectId);
    expect(payload).not.toHaveProperty('$setOnInsert');
    expect(findOneAndUpdateMock).not.toHaveBeenCalled();
  });

  it('updates an existing profile with a single $set', async () => {
    const existing = makeDoc();
    const updated = makeDoc({ is_online: false });
    findOneMock.mockReturnValue({ exec: vi.fn().mockResolvedValue(existing) });
    findByIdAndUpdateMock.mockReturnValue({ exec: vi.fn().mockResolvedValue(updated) });

    await repository.upsertProfile(userId, { isOnline: false }, makeDefaults(userId));

    expect(findByIdAndUpdateMock).toHaveBeenCalledWith(
      existing._id,
      { $set: { is_online: false } },
      { returnDocument: 'after', runValidators: true },
    );
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('returns the existing profile when the update has no fields', async () => {
    const existing = makeDoc();
    findOneMock.mockReturnValue({ exec: vi.fn().mockResolvedValue(existing) });

    const result = await repository.upsertProfile(userId, {}, makeDefaults(userId));

    expect(result?.id).toBe(existing._id.toString());
    expect(findByIdAndUpdateMock).not.toHaveBeenCalled();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('retries as an update when a concurrent insert wins the race', async () => {
    const updated = makeDoc({ is_online: false });
    findOneMock.mockReturnValue({ exec: vi.fn().mockResolvedValue(null) });
    saveMock.mockRejectedValue({ code: DUPLICATE_KEY_ERROR_CODE });
    findOneAndUpdateMock.mockReturnValue({ exec: vi.fn().mockResolvedValue(updated) });

    const result = await repository.upsertProfile(
      userId,
      { isOnline: false },
      makeDefaults(userId),
    );

    expect(result?.id).toBe(updated._id.toString());
    expect(findOneAndUpdateMock).toHaveBeenCalledWith(
      { $or: [{ user_id: new Types.ObjectId(userId) }, { user_id: userId }] },
      { $set: { is_online: false } },
      { returnDocument: 'after', runValidators: true },
    );
  });

  it('rethrows errors that are not duplicate-key errors', async () => {
    findOneMock.mockReturnValue({ exec: vi.fn().mockResolvedValue(null) });
    saveMock.mockRejectedValue(new Error('write failed'));

    await expect(
      repository.upsertProfile(userId, { isOnline: false }, makeDefaults(userId)),
    ).rejects.toThrow('write failed');
    expect(findOneAndUpdateMock).not.toHaveBeenCalled();
  });
});
