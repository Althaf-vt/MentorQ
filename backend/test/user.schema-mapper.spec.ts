import { describe, it, expect } from 'vitest';
import { Types } from 'mongoose';
import { UserSchemaMapper } from '../src/modules/users/repositories/mappers/user.schema-mapper.js';
import type { UserDocument } from '../src/modules/users/schemas/user.schema.js';
import type { UserModel } from '../src/modules/users/types/user.type.js';
import { USER_ROLES } from '../src/common/constants/roles.constants.js';
import { USER_STATUS } from '../src/common/constants/user-status.constants.js';

function makeDoc(overrides: Record<string, unknown> = {}) {
  return {
    _id: new Types.ObjectId(),
    full_name: 'Mentor One',
    email: 'mentor1@example.com',
    password_hash: 'hash',
    role: USER_ROLES.MENTOR,
    status: USER_STATUS.ACTIVE,
    is_verified: true,
    is_online: false,
    favorite_mentors: [],
    ...overrides,
  } as unknown as UserDocument;
}

describe('UserSchemaMapper favorites', () => {
  it('preserves populated favorite mentors as domain objects', () => {
    const favoriteId = new Types.ObjectId();
    const populatedMentor = makeDoc({
      _id: favoriteId,
      full_name: 'Favorite Mentor',
      email: 'favorite@example.com',
    });
    const user = UserSchemaMapper.toDomain(
      makeDoc({ favorite_mentors: [populatedMentor] }),
    );

    expect(user.favoriteMentors).toHaveLength(1);
    expect(user.favoriteMentors[0] as UserModel).toMatchObject({
      id: favoriteId.toString(),
      fullName: 'Favorite Mentor',
      email: 'favorite@example.com',
      role: USER_ROLES.MENTOR,
    });
  });

  it('keeps unpopulated favorite references as id strings', () => {
    const favoriteId = new Types.ObjectId();
    const user = UserSchemaMapper.toDomain(
      makeDoc({ favorite_mentors: [favoriteId] }),
    );

    expect(user.favoriteMentors).toEqual([favoriteId.toString()]);
  });
});
