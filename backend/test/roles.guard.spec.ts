import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from '../src/common/guards/roles.guard.js';
import { ROLES_METADATA_KEY, USER_ROLES } from '../src/common/constants/roles.constants.js';
import type { AuthenticatedUser } from '../src/common/types/authenticated-request.type.js';

describe('RolesGuard', () => {
  const getAllAndOverrideMock = vi.fn();
  const reflector = {
    getAllAndOverride: getAllAndOverrideMock,
  } as unknown as Reflector;
  let guard: RolesGuard;

  beforeEach(() => {
    vi.clearAllMocks();
    guard = new RolesGuard(reflector);
  });

  function createContext(user?: AuthenticatedUser): {
    context: ExecutionContext;
    handler: () => void;
    controllerClass: new () => void;
  } {
    const handler = () => undefined;
    const controllerClass = class {};
    const context = {
      getHandler: () => handler,
      getClass: () => controllerClass,
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
    return { context, handler, controllerClass };
  }

  it('allows access when no roles metadata is present', () => {
    getAllAndOverrideMock.mockReturnValue(undefined);
    const { context } = createContext();

    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows access when the user role matches', () => {
    getAllAndOverrideMock.mockReturnValue([USER_ROLES.ADMIN]);
    const { context } = createContext({
      id: 'admin-1',
      email: 'admin@example.com',
      role: USER_ROLES.ADMIN,
    });

    expect(guard.canActivate(context)).toBe(true);
  });

  it('denies access when the user role does not match', () => {
    getAllAndOverrideMock.mockReturnValue([USER_ROLES.ADMIN]);
    const { context } = createContext({
      id: 'student-1',
      email: 'student@example.com',
      role: USER_ROLES.STUDENT,
    });

    expect(guard.canActivate(context)).toBe(false);
  });

  it('denies access when there is no authenticated user', () => {
    getAllAndOverrideMock.mockReturnValue([USER_ROLES.ADMIN]);
    const { context } = createContext(undefined);

    expect(guard.canActivate(context)).toBe(false);
  });

  it('reads role metadata from the handler and controller class', () => {
    getAllAndOverrideMock.mockReturnValue([USER_ROLES.ADMIN]);
    const { context, handler, controllerClass } = createContext({
      id: 'admin-1',
      email: 'admin@example.com',
      role: USER_ROLES.ADMIN,
    });

    guard.canActivate(context);

    expect(getAllAndOverrideMock).toHaveBeenCalledWith(ROLES_METADATA_KEY, [
      handler,
      controllerClass,
    ]);
  });
});
