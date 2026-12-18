import { describe, it, expect, vi } from 'vitest';
import type { Model } from 'mongoose';
import { UsersRepository } from '../src/modules/users/repositories/users.repository.js';
import type { UserDocument } from '../src/modules/users/schemas/user.schema.js';

const VALID_OBJECT_ID = '507f1f77bcf86cd799439011';

describe('UsersRepository favorite object id guards', () => {
  const model = {
    findById: vi.fn(),
    findByIdAndUpdate: vi.fn(),
  };
  const repository = new UsersRepository(
    model as unknown as Model<UserDocument>,
  );

  it('returns null without querying for malformed ids', async () => {
    await expect(
      repository.findByIdPopulated('not-an-id', 'favorite_mentors'),
    ).resolves.toBeNull();
    await expect(
      repository.addFavoriteMentor(VALID_OBJECT_ID, 'bad-mentor-id'),
    ).resolves.toBeNull();
    await expect(
      repository.removeFavoriteMentor('bad-user-id', VALID_OBJECT_ID),
    ).resolves.toBeNull();

    expect(model.findById).not.toHaveBeenCalled();
    expect(model.findByIdAndUpdate).not.toHaveBeenCalled();
  });
});
