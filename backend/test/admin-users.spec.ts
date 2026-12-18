import { describe, it, expect, vi } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UserDtoMapper } from '../src/modules/users/mappers/user.dto-mapper.js';
import type { UserModel } from '../src/modules/users/types/user.type.js';
import { AdminUsersService } from '../src/modules/admin/services/admin-users.service.js';
import type { UsersService } from '../src/modules/users/services/users.service.js';
import { UpdateUserStatusDto } from '../src/modules/admin/dto/users.dto.js';
import { USER_ROLES } from '../src/common/constants/roles.constants.js';
import { USER_STATUS } from '../src/common/constants/user-status.constants.js';

const CREATED_AT = new Date('2026-01-15T10:00:00.000Z');

function makeUser(overrides: Partial<UserModel> = {}): UserModel {
  return {
    id: 'user-1',
    _id: 'user-1',
    fullName: 'Admin List User',
    full_name: 'Admin List User',
    email: 'list@example.com',
    passwordHash: 'hash',
    password_hash: 'hash',
    role: USER_ROLES.MENTOR,
    status: USER_STATUS.SUSPENDED,
    isVerified: true,
    is_verified: true,
    isOnline: true,
    favoriteMentors: [],
    createdAt: CREATED_AT,
    ...overrides,
  };
}

describe('Admin users list contract', () => {
  it('maps users to the complete camelCase admin list DTO', () => {
    const dto = UserDtoMapper.toSummaryDto(makeUser());

    expect(dto).toEqual({
      id: 'user-1',
      fullName: 'Admin List User',
      email: 'list@example.com',
      role: USER_ROLES.MENTOR,
      status: USER_STATUS.SUSPENDED,
      isVerified: true,
      createdAt: CREATED_AT,
      isOnline: true,
    });
  });

  it('falls back to compatibility aliases when canonical fields are missing', () => {
    const dto = UserDtoMapper.toSummaryDto(
      makeUser({
        fullName: '',
        full_name: 'Legacy Name',
        isVerified: undefined,
        is_verified: true,
      }),
    );

    expect(dto.fullName).toBe('Legacy Name');
    expect(dto.isVerified).toBe(true);
  });

  it('maps the paginated admin envelope and status response from the DTO mapper', () => {
    const user = makeUser();
    const page = UserDtoMapper.toPaginatedSummaryResponseDto([user], 12, 2, 5);
    const status = UserDtoMapper.toStatusResponseDto(user);

    expect(page.meta).toEqual({
      total: 12,
      page: 2,
      limit: 5,
      totalPages: 3,
    });
    expect(page.data).toEqual([UserDtoMapper.toSummaryDto(user)]);
    expect(status).toEqual({
      id: 'user-1',
      fullName: 'Admin List User',
      email: 'list@example.com',
      role: USER_ROLES.MENTOR,
      status: USER_STATUS.SUSPENDED,
    });
  });

  it('delegates pagination and role filters to UsersService', async () => {
    const page = {
      data: [UserDtoMapper.toSummaryDto(makeUser())],
      meta: { total: 1, page: 2, limit: 5, totalPages: 1 },
    };
    const listUsers = vi.fn().mockResolvedValue(page);
    const service = new AdminUsersService({
      listUsers,
    } as unknown as UsersService);

    await expect(service.listUsers(2, 5, USER_ROLES.MENTOR)).resolves.toBe(
      page,
    );
    expect(listUsers).toHaveBeenCalledWith(2, 5, USER_ROLES.MENTOR);
  });

  it('validates admin user status against shared status values', async () => {
    const valid = plainToInstance(UpdateUserStatusDto, {
      status: USER_STATUS.BANNED,
    });
    const invalid = plainToInstance(UpdateUserStatusDto, {
      status: 'PENDING',
    });

    await expect(validate(valid)).resolves.toHaveLength(0);
    await expect(validate(invalid)).resolves.not.toHaveLength(0);
  });
});
