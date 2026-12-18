import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Test } from '@nestjs/testing';
import {
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthGuard, PassportModule } from '@nestjs/passport';
import request from 'supertest';
import { MetricsController } from '../src/modules/admin/controllers/metrics.controller.js';
import { AdminUsersController } from '../src/modules/admin/controllers/admin-users.controller.js';
import { SettingsController } from '../src/modules/admin/controllers/settings.controller.js';
import { MetricsService } from '../src/modules/admin/services/metrics.service.js';
import { AdminUsersService } from '../src/modules/admin/services/admin-users.service.js';
import { SettingsService } from '../src/modules/platform-settings/services/settings.service.js';
import { AuthController } from '../src/modules/auth/controllers/auth.controller.js';
import { AuthService } from '../src/modules/auth/services/auth.service.js';
import { PasswordResetService } from '../src/modules/auth/services/password-reset.service.js';
import { JwtStrategy } from '../src/modules/auth/strategies/jwt.strategy.js';
import { UsersController } from '../src/modules/users/controllers/users.controller.js';
import { UsersService } from '../src/modules/users/services/users.service.js';
import { TicketsController } from '../src/modules/tickets/controllers/tickets.controller.js';
import { TicketsService } from '../src/modules/tickets/services/tickets.service.js';
import { SessionsController } from '../src/modules/sessions/controllers/sessions.controller.js';
import { SessionsService } from '../src/modules/sessions/services/sessions.service.js';
import { MessagesController } from '../src/modules/chat/controllers/messages.controller.js';
import { MessagesService } from '../src/modules/chat/services/messages.service.js';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard.js';
import { AppException, ErrorCode } from '../src/common/exceptions/app.exception.js';
import { AppExceptionFilter } from '../src/common/filters/app-exception.filter.js';
import {
  TOKEN_ACTORS,
  USER_ROLES,
  type UserRoleType,
} from '../src/common/constants/roles.constants.js';
import { TOKEN_TYPES } from '../src/common/constants/token.constants.js';
import { USER_STATUS } from '../src/common/constants/user-status.constants.js';
import { AUTH_CONFIG } from '../src/modules/auth/constants/auth.constants.js';
import { TICKET_STATUS } from '../src/modules/tickets/constants/tickets.constants.js';
import { SESSION_STATUS } from '../src/modules/sessions/constants/sessions.constants.js';
import type { TicketModel } from '../src/modules/tickets/types/ticket.type.js';
import type { SessionModel } from '../src/modules/sessions/types/session.type.js';
import type { UserModel } from '../src/modules/users/types/user.type.js';

const TEST_JWT_SECRET = 'authorization-test-secret';
const REFRESH_COOKIE = `${AUTH_CONFIG.REFRESH_TOKEN_COOKIE_NAME}=refresh-token-1`;

type FakeActor = {
  id: string;
  email: string;
  role: UserRoleType;
};

const ACTORS_BY_TOKEN: Record<string, FakeActor> = {
  'admin-token': {
    id: 'admin-1',
    email: 'admin@example.com',
    role: USER_ROLES.ADMIN,
  },
  'student-token': {
    id: 'student-1',
    email: 'student@example.com',
    role: USER_ROLES.STUDENT,
  },
  'other-student-token': {
    id: 'student-2',
    email: 'student2@example.com',
    role: USER_ROLES.STUDENT,
  },
  'mentor-token': {
    id: 'mentor-1',
    email: 'mentor@example.com',
    role: USER_ROLES.MENTOR,
  },
  'other-mentor-token': {
    id: 'mentor-2',
    email: 'mentor2@example.com',
    role: USER_ROLES.MENTOR,
  },
};

class FakeTokenAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: FakeActor;
    }>();
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ')
      ? header.slice('Bearer '.length)
      : undefined;
    const actor = token ? ACTORS_BY_TOKEN[token] : undefined;

    if (!actor) {
      throw new UnauthorizedException();
    }

    req.user = actor;
    return true;
  }
}

function makeTicket(overrides: Partial<TicketModel> = {}): TicketModel {
  return {
    id: 'ticket-1',
    studentId: 'student-1',
    mentorId: null,
    topic: 'React hooks debugging',
    description: 'Need help understanding stale closures in hooks',
    requestedMinutes: 30,
    status: TICKET_STATUS.PENDING,
    scheduledTime: null,
    actualTimeSpentMinutes: 0,
    tags: ['react'],
    guidanceMessage: null,
    statusHistory: [
      {
        status: TICKET_STATUS.PENDING,
        timestamp: new Date('2026-01-01T00:00:00Z'),
      },
    ],
    ...overrides,
  };
}

function makeSession(overrides: Partial<SessionModel> = {}): SessionModel {
  return {
    id: 'session-1',
    ticketId: 'ticket-1',
    mentorId: 'mentor-1',
    studentId: 'student-1',
    startedAt: new Date('2026-01-01T00:00:00Z'),
    allocatedMinutes: 30,
    extendedMinutes: 0,
    endedAt: null,
    actualDurationMinutes: 0,
    sessionStatus: SESSION_STATUS.ACTIVE,
    resolutionNotes: null,
    ...overrides,
  };
}

function makeUser(overrides: Partial<UserModel> = {}): UserModel {
  return {
    id: 'student-1',
    _id: 'student-1',
    fullName: 'Test Student',
    full_name: 'Test Student',
    email: 'student@example.com',
    passwordHash: 'hash',
    password_hash: 'hash',
    role: USER_ROLES.STUDENT,
    status: USER_STATUS.ACTIVE,
    isVerified: true,
    is_verified: true,
    isOnline: false,
    favoriteMentors: [],
    tokenVersion: 0,
    ...overrides,
  };
}

describe('Admin route role matrix', () => {
  const metricsService = { getGlobalMetrics: vi.fn() };
  const adminUsersService = { listUsers: vi.fn(), updateUserStatus: vi.fn() };
  const settingsService = { getSettings: vi.fn(), updateSettings: vi.fn() };
  let app: INestApplication;

  beforeEach(async () => {
    vi.clearAllMocks();
    metricsService.getGlobalMetrics.mockResolvedValue({
      students: { total: 2, suspended: 0, active: 2 },
      mentors: { total: 1, suspended: 0, active: 1 },
      sessions: { total: 3 },
      tickets: { pending: 1 },
    });
    adminUsersService.listUsers.mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 10, totalPages: 0 },
    });
    settingsService.getSettings.mockResolvedValue({
      allowStudentRegistration: true,
      allowMentorRegistration: true,
      platformName: 'MentorQ',
      platformDescription: 'Mentor marketplace',
      logoUrl: '/logo.png',
    });

    const moduleRef = await Test.createTestingModule({
      controllers: [MetricsController, AdminUsersController, SettingsController],
      providers: [
        Reflector,
        { provide: MetricsService, useValue: metricsService },
        { provide: AdminUsersService, useValue: adminUsersService },
        { provide: SettingsService, useValue: settingsService },
      ],
    })
      .overrideGuard(AuthGuard('admin-jwt'))
      .useValue(new FakeTokenAuthGuard())
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new AppExceptionFilter());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const adminRoutes = [
    '/api/v1/admin/metrics',
    '/api/v1/admin/users',
    '/api/v1/admin/settings',
  ];

  it.each(adminRoutes)('rejects student tokens on %s with 403', async (path) => {
    await request(app.getHttpServer())
      .get(path)
      .set('Authorization', 'Bearer student-token')
      .expect(403);

    expect(metricsService.getGlobalMetrics).not.toHaveBeenCalled();
    expect(adminUsersService.listUsers).not.toHaveBeenCalled();
    expect(settingsService.getSettings).not.toHaveBeenCalled();
  });

  it.each(adminRoutes)('rejects mentor tokens on %s with 403', async (path) => {
    await request(app.getHttpServer())
      .get(path)
      .set('Authorization', 'Bearer mentor-token')
      .expect(403);

    expect(metricsService.getGlobalMetrics).not.toHaveBeenCalled();
    expect(adminUsersService.listUsers).not.toHaveBeenCalled();
    expect(settingsService.getSettings).not.toHaveBeenCalled();
  });

  it.each(adminRoutes)('allows admin tokens on %s with 200', async (path) => {
    await request(app.getHttpServer())
      .get(path)
      .set('Authorization', 'Bearer admin-token')
      .expect(200);
  });

  it('rejects unauthenticated admin requests with 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/admin/metrics').expect(401);
  });
});

describe('Suspended account rejection at HTTP boundary', () => {
  const loginMock = vi.fn();
  const refreshSessionMock = vi.fn();
  const findByIdOrNullMock = vi.fn();
  const findByIdMock = vi.fn();
  let app: INestApplication;
  let authApp: INestApplication;
  const jwtService = new JwtService({ secret: TEST_JWT_SECRET });

  function accessToken(): string {
    return jwtService.sign({
      sub: 'student-1',
      email: 'student@example.com',
      role: USER_ROLES.STUDENT,
      actor: TOKEN_ACTORS.USER,
      tokenType: TOKEN_TYPES.ACCESS,
      tokenVersion: 0,
    });
  }

  beforeEach(async () => {
    vi.clearAllMocks();

    const authModule = await Test.createTestingModule({
      imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: {
            login: loginMock,
            refreshSession: refreshSessionMock,
            logout: vi.fn(),
            verifyOtp: vi.fn(),
            validateGoogleUser: vi.fn(),
          },
        },
        {
          provide: PasswordResetService,
          useValue: {
            requestPasswordReset: vi.fn(),
            verifyPasswordResetOtp: vi.fn(),
            resetPassword: vi.fn(),
          },
        },
        { provide: ConfigService, useValue: { get: vi.fn() } },
      ],
    }).compile();

    authApp = authModule.createNestApplication();
    authApp.useGlobalFilters(new AppExceptionFilter());
    await authApp.init();

    const usersService = {
      findByIdOrNull: findByIdOrNullMock,
      findById: findByIdMock,
    } as unknown as UsersService;
    const configService = {
      getOrThrow: vi.fn().mockReturnValue(TEST_JWT_SECRET),
    } as unknown as ConfigService;

    const protectedModule = await Test.createTestingModule({
      imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: usersService },
        { provide: ConfigService, useValue: configService },
        JwtStrategy,
      ],
    }).compile();

    app = protectedModule.createNestApplication();
    app.useGlobalFilters(new AppExceptionFilter());
    await app.init();
  });

  afterEach(async () => {
    await app?.close();
    await authApp?.close();
  });

  it('returns 403 ACCOUNT_SUSPENDED when a suspended user logs in', async () => {
    loginMock.mockRejectedValue(
      new AppException(ErrorCode.ACCOUNT_SUSPENDED, 'Account suspended'),
    );

    const response = await request(authApp.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'suspended@example.com', password: 'Password123!' })
      .expect(403);

    expect(response.body.errorCode).toBe(ErrorCode.ACCOUNT_SUSPENDED);
  });

  it('returns 403 ACCOUNT_SUSPENDED when a suspended user refreshes', async () => {
    refreshSessionMock.mockRejectedValue(
      new AppException(ErrorCode.ACCOUNT_SUSPENDED, 'Account suspended'),
    );

    const response = await request(authApp.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', REFRESH_COOKIE)
      .expect(403);

    expect(response.body.errorCode).toBe(ErrorCode.ACCOUNT_SUSPENDED);
    expect(refreshSessionMock).toHaveBeenCalledWith('refresh-token-1');
  });

  it('returns 403 ACCOUNT_SUSPENDED when a suspended user uses an access token', async () => {
    findByIdOrNullMock.mockResolvedValue(
      makeUser({ status: USER_STATUS.SUSPENDED }),
    );

    const response = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken()}`)
      .expect(403);

    expect(response.body.errorCode).toBe(ErrorCode.ACCOUNT_SUSPENDED);
    expect(findByIdMock).not.toHaveBeenCalled();
  });

  it('allows an active user access token through the protected route', async () => {
    findByIdOrNullMock.mockResolvedValue(makeUser());
    findByIdMock.mockResolvedValue(makeUser());

    const response = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken()}`)
      .expect(200);

    expect(response.body.data).toMatchObject({
      id: 'student-1',
      email: 'student@example.com',
      role: USER_ROLES.STUDENT,
    });
  });
});

describe('Ticket, session, and chat ownership HTTP matrix', () => {
  const ticketsService = {
    createTicket: vi.fn(),
    getPendingPool: vi.fn(),
    claimTicket: vi.fn(),
    getStudentTickets: vi.fn(),
    getMentorTickets: vi.fn(),
    getTicketById: vi.fn(),
    resolveWithGuidance: vi.fn(),
    cancelTicket: vi.fn(),
    getQueuePosition: vi.fn(),
  };
  const sessionsService = {
    startSession: vi.fn(),
    getSessionByTicketId: vi.fn(),
    endSession: vi.fn(),
    getActiveSessionByMentor: vi.fn(),
    getActiveSessionByStudent: vi.fn(),
  };
  const messagesService = {
    sendMessage: vi.fn(),
    getSessionMessages: vi.fn(),
    markAsRead: vi.fn(),
  };
  let app: INestApplication;

  beforeEach(async () => {
    vi.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      controllers: [TicketsController, SessionsController, MessagesController],
      providers: [
        Reflector,
        { provide: TicketsService, useValue: ticketsService },
        { provide: SessionsService, useValue: sessionsService },
        { provide: MessagesService, useValue: messagesService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(new FakeTokenAuthGuard())
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new AppExceptionFilter());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('rejects a student claiming a ticket with 403', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tickets/ticket-1/claim')
      .set('Authorization', 'Bearer student-token')
      .expect(403);

    expect(ticketsService.claimTicket).not.toHaveBeenCalled();
  });

  it('lets a mentor claim a pending ticket and returns the assigned ticket', async () => {
    ticketsService.claimTicket.mockResolvedValue(
      makeTicket({ status: TICKET_STATUS.APPROVED, mentorId: 'mentor-1' }),
    );

    const response = await request(app.getHttpServer())
      .post('/api/v1/tickets/ticket-1/claim')
      .set('Authorization', 'Bearer mentor-token')
      .expect(201);

    expect(response.body).toMatchObject({
      id: 'ticket-1',
      status: TICKET_STATUS.APPROVED,
      mentorId: 'mentor-1',
    });
    expect(ticketsService.claimTicket).toHaveBeenCalledWith(
      'ticket-1',
      expect.objectContaining({ id: 'mentor-1', role: USER_ROLES.MENTOR }),
    );
  });

  it('returns 409 when a second mentor claims an already claimed ticket', async () => {
    ticketsService.claimTicket.mockRejectedValue(
      new AppException(ErrorCode.CONFLICT, 'Ticket has already been claimed.'),
    );

    const response = await request(app.getHttpServer())
      .post('/api/v1/tickets/ticket-1/claim')
      .set('Authorization', 'Bearer other-mentor-token')
      .expect(409);

    expect(response.body.errorCode).toBe(ErrorCode.CONFLICT);
  });

  it('rejects an unrelated mentor reading or cancelling a student ticket with 403', async () => {
    ticketsService.getTicketById.mockRejectedValue(
      new AppException(ErrorCode.FORBIDDEN, 'Forbidden'),
    );
    ticketsService.cancelTicket.mockRejectedValue(
      new AppException(ErrorCode.FORBIDDEN, 'Forbidden'),
    );

    await request(app.getHttpServer())
      .get('/api/v1/tickets/ticket-1')
      .set('Authorization', 'Bearer other-mentor-token')
      .expect(403);

    await request(app.getHttpServer())
      .patch('/api/v1/tickets/ticket-1/status')
      .set('Authorization', 'Bearer other-mentor-token')
      .send({ status: TICKET_STATUS.CANCELLED, feedback_note: 'not mine' })
      .expect(403);

    expect(ticketsService.cancelTicket).toHaveBeenCalledWith(
      'ticket-1',
      expect.objectContaining({ id: 'mentor-2' }),
      'not mine',
    );
  });

  it('returns 409 when starting a session or claiming a terminal ticket', async () => {
    ticketsService.claimTicket.mockRejectedValue(
      new AppException(ErrorCode.CONFLICT, 'Ticket is not claimable.'),
    );
    sessionsService.startSession.mockRejectedValue(
      new AppException(ErrorCode.CONFLICT, 'Ticket is in a terminal state.'),
    );

    const claimResponse = await request(app.getHttpServer())
      .post('/api/v1/tickets/ticket-1/claim')
      .set('Authorization', 'Bearer mentor-token')
      .expect(409);
    expect(claimResponse.body.errorCode).toBe(ErrorCode.CONFLICT);

    const startResponse = await request(app.getHttpServer())
      .post('/api/v1/sessions/start/ticket-1')
      .set('Authorization', 'Bearer mentor-token')
      .expect(409);
    expect(startResponse.body.errorCode).toBe(ErrorCode.CONFLICT);
  });

  it('rejects a student starting a session with 403', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/sessions/start/ticket-1')
      .set('Authorization', 'Bearer student-token')
      .expect(403);

    expect(sessionsService.startSession).not.toHaveBeenCalled();
  });

  it('lets the assigned mentor start an approved ticket session', async () => {
    sessionsService.startSession.mockResolvedValue(makeSession());

    const response = await request(app.getHttpServer())
      .post('/api/v1/sessions/start/ticket-1')
      .set('Authorization', 'Bearer mentor-token')
      .expect(201);

    expect(response.body).toMatchObject({
      id: 'session-1',
      ticketId: 'ticket-1',
      mentorId: 'mentor-1',
      sessionStatus: SESSION_STATUS.ACTIVE,
    });
    expect(sessionsService.startSession).toHaveBeenCalledWith(
      'ticket-1',
      expect.objectContaining({ id: 'mentor-1', role: USER_ROLES.MENTOR }),
    );
  });

  it('rejects a non-participant reading or ending a session with 403', async () => {
    sessionsService.getSessionByTicketId.mockRejectedValue(
      new AppException(ErrorCode.FORBIDDEN, 'Not a session participant'),
    );
    sessionsService.endSession.mockRejectedValue(
      new AppException(ErrorCode.FORBIDDEN, 'Not a session participant'),
    );

    await request(app.getHttpServer())
      .get('/api/v1/sessions/ticket/ticket-1')
      .set('Authorization', 'Bearer other-student-token')
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/sessions/session-1/end')
      .set('Authorization', 'Bearer other-student-token')
      .send({})
      .expect(403);

    expect(sessionsService.endSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({ id: 'student-2' }),
      undefined,
    );
  });

  it('returns 409 when ending an already ended session', async () => {
    sessionsService.endSession.mockRejectedValue(
      new AppException(ErrorCode.CONFLICT, 'Session is not active.'),
    );

    const response = await request(app.getHttpServer())
      .post('/api/v1/sessions/session-1/end')
      .set('Authorization', 'Bearer mentor-token')
      .send({})
      .expect(409);

    expect(response.body.errorCode).toBe(ErrorCode.CONFLICT);
  });

  it('rejects a non-participant reading chat messages with 403', async () => {
    messagesService.getSessionMessages.mockRejectedValue(
      new AppException(ErrorCode.FORBIDDEN, 'Not a session participant'),
    );

    await request(app.getHttpServer())
      .get('/api/v1/chat/session/session-1')
      .set('Authorization', 'Bearer other-mentor-token')
      .expect(403);

    expect(messagesService.getSessionMessages).toHaveBeenCalledWith(
      'session-1',
      'mentor-2',
    );
  });
});
