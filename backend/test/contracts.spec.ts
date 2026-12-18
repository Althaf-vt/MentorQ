import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Test } from '@nestjs/testing';
import {
  UnauthorizedException,
  ValidationPipe,
  type CanActivate,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import request from 'supertest';
import { TicketsController } from '../src/modules/tickets/controllers/tickets.controller.js';
import { TicketsService } from '../src/modules/tickets/services/tickets.service.js';
import { SessionsController } from '../src/modules/sessions/controllers/sessions.controller.js';
import { SessionsService } from '../src/modules/sessions/services/sessions.service.js';
import { MessagesController } from '../src/modules/chat/controllers/messages.controller.js';
import { MessagesService } from '../src/modules/chat/services/messages.service.js';
import { UsersController } from '../src/modules/users/controllers/users.controller.js';
import { UsersService } from '../src/modules/users/services/users.service.js';
import { MentorProfilesController } from '../src/modules/mentor-profiles/controllers/mentor-profiles.controller.js';
import { MentorProfilesService } from '../src/modules/mentor-profiles/services/mentor-profiles.service.js';
import {
  MENTOR_PROFILES_REPOSITORY,
  type IMentorProfilesRepository,
} from '../src/modules/mentor-profiles/repositories/mentor-profiles.repository.interface.js';
import { AdminUsersController } from '../src/modules/admin/controllers/admin-users.controller.js';
import { AdminUsersService } from '../src/modules/admin/services/admin-users.service.js';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard.js';
import { AppExceptionFilter } from '../src/common/filters/app-exception.filter.js';
import {
  USER_ROLES,
  type UserRoleType,
} from '../src/common/constants/roles.constants.js';
import { USER_STATUS } from '../src/common/constants/user-status.constants.js';
import { TICKET_STATUS } from '../src/modules/tickets/constants/tickets.constants.js';
import { SESSION_STATUS } from '../src/modules/sessions/constants/sessions.constants.js';
import { MENTOR_PROFILE_DEFAULTS } from '../src/modules/mentor-profiles/constants/mentor-profiles.constants.js';
import type { TicketModel } from '../src/modules/tickets/types/ticket.type.js';
import type { SessionModel } from '../src/modules/sessions/types/session.type.js';
import type { MessageModel } from '../src/modules/chat/types/message.type.js';
import type { MentorProfileModel } from '../src/modules/mentor-profiles/types/mentor-profile.type.js';
import type {
  MentorDirectoryEntryDto,
  PaginatedUsersResponseDto,
} from '../src/modules/users/types/user.type.js';

const TIMESTAMP = new Date('2026-02-01T09:30:00.000Z');
const ISO_TIMESTAMP = TIMESTAMP.toISOString();

type FakeActor = {
  id: string;
  email: string;
  role: UserRoleType;
};

const ACTORS_BY_TOKEN: Record<string, FakeActor> = {
  'student-token': {
    id: 'student-1',
    email: 'student@example.com',
    role: USER_ROLES.STUDENT,
  },
  'mentor-token': {
    id: 'mentor-1',
    email: 'mentor@example.com',
    role: USER_ROLES.MENTOR,
  },
  'admin-token': {
    id: 'admin-1',
    email: 'admin@example.com',
    role: USER_ROLES.ADMIN,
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
    mentorId: 'mentor-1',
    topic: 'Debugging session',
    description: 'Need help with hooks',
    requestedMinutes: 15,
    status: TICKET_STATUS.ACTIVE,
    scheduledTime: TIMESTAMP,
    actualTimeSpentMinutes: 5,
    tags: ['react'],
    guidanceMessage: 'Try isolating state',
    statusHistory: [
      {
        status: TICKET_STATUS.CANCELLED,
        timestamp: TIMESTAMP,
        feedback_note: 'Rescheduled',
      },
      {
        status: TICKET_STATUS.ACTIVE,
        timestamp: TIMESTAMP,
      },
    ],
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
    ...overrides,
  };
}

function makeSession(overrides: Partial<SessionModel> = {}): SessionModel {
  return {
    id: 'session-1',
    ticketId: 'ticket-1',
    mentorId: 'mentor-1',
    studentId: 'student-1',
    startedAt: TIMESTAMP,
    allocatedMinutes: 30,
    extendedMinutes: 0,
    endedAt: null,
    actualDurationMinutes: 0,
    sessionStatus: SESSION_STATUS.ACTIVE,
    resolutionNotes: null,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
    ...overrides,
  };
}

function makeMessage(overrides: Partial<MessageModel> = {}): MessageModel {
  return {
    id: 'message-1',
    sessionId: 'session-1',
    senderId: 'student-1',
    messageText: 'Hello mentor',
    sentAt: TIMESTAMP,
    readStatus: false,
    ...overrides,
  };
}

function makeMentorProfile(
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
      start: '10:00',
      end: '19:00',
      timezone: 'America/New_York',
    },
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
    ...overrides,
  };
}

describe('API response contracts', () => {
  const ticketsService = { getTicketById: vi.fn() };
  const sessionsService = { getSessionByTicketId: vi.fn() };
  const messagesService = { getSessionMessages: vi.fn() };
  const usersService = { getFavoriteMentors: vi.fn() };
  const adminUsersService = { listUsers: vi.fn() };
  const mentorProfilesRepository = {
    findByUserId: vi.fn(),
    upsertProfile: vi.fn(),
  };
  let app: INestApplication;

  beforeEach(async () => {
    vi.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      controllers: [
        TicketsController,
        SessionsController,
        MessagesController,
        UsersController,
        MentorProfilesController,
        AdminUsersController,
      ],
      providers: [
        Reflector,
        { provide: TicketsService, useValue: ticketsService },
        { provide: SessionsService, useValue: sessionsService },
        { provide: MessagesService, useValue: messagesService },
        { provide: UsersService, useValue: usersService },
        { provide: AdminUsersService, useValue: adminUsersService },
        {
          provide: MENTOR_PROFILES_REPOSITORY,
          useValue: mentorProfilesRepository as unknown as IMentorProfilesRepository,
        },
        MentorProfilesService,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(new FakeTokenAuthGuard())
      .overrideGuard(AuthGuard('admin-jwt'))
      .useValue(new FakeTokenAuthGuard())
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new AppExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns camelCase ticket fields with nested feedbackNote', async () => {
    ticketsService.getTicketById.mockResolvedValue(makeTicket());

    const response = await request(app.getHttpServer())
      .get('/api/v1/tickets/ticket-1')
      .set('Authorization', 'Bearer student-token')
      .expect(200);

    expect(response.body).toEqual({
      id: 'ticket-1',
      studentId: 'student-1',
      mentorId: 'mentor-1',
      topic: 'Debugging session',
      description: 'Need help with hooks',
      requestedMinutes: 15,
      status: TICKET_STATUS.ACTIVE,
      scheduledTime: ISO_TIMESTAMP,
      actualTimeSpentMinutes: 5,
      tags: ['react'],
      guidanceMessage: 'Try isolating state',
      statusHistory: [
        {
          status: TICKET_STATUS.CANCELLED,
          timestamp: ISO_TIMESTAMP,
          feedbackNote: 'Rescheduled',
        },
        {
          status: TICKET_STATUS.ACTIVE,
          timestamp: ISO_TIMESTAMP,
        },
      ],
      createdAt: ISO_TIMESTAMP,
      updatedAt: ISO_TIMESTAMP,
    });
    expect(response.body).not.toHaveProperty('requested_minutes');
    expect(response.body.statusHistory[0]).not.toHaveProperty('feedback_note');
    expect(ticketsService.getTicketById).toHaveBeenCalledWith(
      'ticket-1',
      expect.objectContaining({ id: 'student-1', role: USER_ROLES.STUDENT }),
    );
  });

  it('returns camelCase session fields', async () => {
    sessionsService.getSessionByTicketId.mockResolvedValue(makeSession());

    const response = await request(app.getHttpServer())
      .get('/api/v1/sessions/ticket/ticket-1')
      .set('Authorization', 'Bearer student-token')
      .expect(200);

    expect(response.body).toEqual({
      id: 'session-1',
      ticketId: 'ticket-1',
      mentorId: 'mentor-1',
      studentId: 'student-1',
      startedAt: ISO_TIMESTAMP,
      allocatedMinutes: 30,
      extendedMinutes: 0,
      endedAt: null,
      actualDurationMinutes: 0,
      sessionStatus: SESSION_STATUS.ACTIVE,
      resolutionNotes: null,
      createdAt: ISO_TIMESTAMP,
      updatedAt: ISO_TIMESTAMP,
    });
    expect(response.body).not.toHaveProperty('session_status');
    expect(response.body).not.toHaveProperty('allocated_minutes');
    expect(sessionsService.getSessionByTicketId).toHaveBeenCalledWith(
      'ticket-1',
      'student-1',
    );
  });

  it('returns camelCase chat message fields', async () => {
    messagesService.getSessionMessages.mockResolvedValue([makeMessage()]);

    const response = await request(app.getHttpServer())
      .get('/api/v1/chat/session/session-1')
      .set('Authorization', 'Bearer student-token')
      .expect(200);

    expect(response.body).toEqual([
      {
        id: 'message-1',
        sessionId: 'session-1',
        senderId: 'student-1',
        messageText: 'Hello mentor',
        sentAt: ISO_TIMESTAMP,
        readStatus: false,
      },
    ]);
    expect(response.body[0]).not.toHaveProperty('message_text');
    expect(response.body[0]).not.toHaveProperty('sender_id');
  });

  it('returns favorite mentors as objects with camelCase mentor profiles', async () => {
    const favorite: MentorDirectoryEntryDto = {
      id: 'mentor-1',
      fullName: 'Mentor One',
      email: 'mentor@example.com',
      role: USER_ROLES.MENTOR,
      status: USER_STATUS.ACTIVE,
      isVerified: true,
      isOnline: true,
      mentorProfile: makeMentorProfile(),
    };
    usersService.getFavoriteMentors.mockResolvedValue([favorite]);

    const response = await request(app.getHttpServer())
      .get('/api/v1/users/me/favorites')
      .set('Authorization', 'Bearer student-token')
      .expect(200);

    expect(response.body).toEqual({
      status: 'success',
      data: [
        {
          id: 'mentor-1',
          fullName: 'Mentor One',
          email: 'mentor@example.com',
          role: USER_ROLES.MENTOR,
          status: USER_STATUS.ACTIVE,
          isVerified: true,
          isOnline: true,
          mentorProfile: {
            id: 'profile-1',
            userId: 'mentor-1',
            expertiseTags: ['React'],
            dailyAvailableMinutes: 120,
            remainingMinutesToday: 120,
            isOnline: true,
            ratingAvg: 4.8,
            operatingHours: {
              start: '10:00',
              end: '19:00',
              timezone: 'America/New_York',
            },
            createdAt: ISO_TIMESTAMP,
            updatedAt: ISO_TIMESTAMP,
          },
        },
      ],
    });
    expect(response.body.data[0]).not.toHaveProperty('_id');
    expect(response.body.data[0].mentorProfile).not.toHaveProperty(
      'expertise_tags',
    );
    expect(usersService.getFavoriteMentors).toHaveBeenCalledWith('student-1');
  });

  it('returns admin users with fullName, email, status, and createdAt', async () => {
    const page: PaginatedUsersResponseDto = {
      data: [
        {
          id: 'user-1',
          fullName: 'Admin List User',
          email: 'list@example.com',
          role: USER_ROLES.MENTOR,
          status: USER_STATUS.SUSPENDED,
          isVerified: true,
          createdAt: TIMESTAMP,
          isOnline: true,
        },
      ],
      meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
    };
    adminUsersService.listUsers.mockResolvedValue(page);

    const response = await request(app.getHttpServer())
      .get('/api/v1/admin/users')
      .set('Authorization', 'Bearer admin-token')
      .expect(200);

    expect(response.body).toEqual({
      data: [
        {
          id: 'user-1',
          fullName: 'Admin List User',
          email: 'list@example.com',
          role: USER_ROLES.MENTOR,
          status: USER_STATUS.SUSPENDED,
          isVerified: true,
          createdAt: ISO_TIMESTAMP,
          isOnline: true,
        },
      ],
      meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
    });
    expect(response.body.data[0]).not.toHaveProperty('full_name');
    expect(response.body.data[0]).not.toHaveProperty('created_at');
    expect(adminUsersService.listUsers).toHaveBeenCalledWith(1, 10, undefined);
  });

  it('creates a first-time mentor profile and returns the persisted timezone', async () => {
    const profile = makeMentorProfile();
    mentorProfilesRepository.upsertProfile.mockResolvedValue(profile);

    const response = await request(app.getHttpServer())
      .patch('/api/v1/mentors/me')
      .set('Authorization', 'Bearer mentor-token')
      .send({
        operatingHours: {
          startTime: '10:00',
          endTime: '19:00',
          timezone: 'America/New_York',
        },
        dailyAvailability: 120,
        isOnline: true,
        expertiseTags: ['React'],
      })
      .expect(200);

    expect(response.body).toEqual({
      status: 'success',
      data: {
        id: 'profile-1',
        userId: 'mentor-1',
        expertiseTags: ['React'],
        dailyAvailableMinutes: 120,
        remainingMinutesToday: 120,
        isOnline: true,
        ratingAvg: 4.8,
        operatingHours: {
          start: '10:00',
          end: '19:00',
          timezone: 'America/New_York',
        },
        createdAt: ISO_TIMESTAMP,
        updatedAt: ISO_TIMESTAMP,
      },
    });
    expect(mentorProfilesRepository.upsertProfile).toHaveBeenCalledWith(
      'mentor-1',
      {
        isOnline: true,
        dailyAvailableMinutes: 120,
        operatingHours: {
          start: '10:00',
          end: '19:00',
          timezone: 'America/New_York',
        },
        expertiseTags: ['React'],
      },
      {
        userId: 'mentor-1',
        expertiseTags: ['React'],
        dailyAvailableMinutes: 120,
        remainingMinutesToday: MENTOR_PROFILE_DEFAULTS.REMAINING_MINUTES_TODAY,
        isOnline: true,
        ratingAvg: MENTOR_PROFILE_DEFAULTS.RATING_AVG,
        operatingHours: {
          start: '10:00',
          end: '19:00',
          timezone: 'America/New_York',
        },
      },
    );

    mentorProfilesRepository.findByUserId.mockResolvedValue(profile);
    const getResponse = await request(app.getHttpServer())
      .get('/api/v1/mentors/me')
      .set('Authorization', 'Bearer mentor-token')
      .expect(200);

    expect(getResponse.body.data.operatingHours).toEqual({
      start: '10:00',
      end: '19:00',
      timezone: 'America/New_York',
    });
  });

  it('returns HH:mm default hours when a mentor has no stored profile', async () => {
    mentorProfilesRepository.findByUserId.mockResolvedValue(null);

    const response = await request(app.getHttpServer())
      .get('/api/v1/mentors/me')
      .set('Authorization', 'Bearer mentor-token')
      .expect(200);

    expect(response.body.data).toMatchObject({
      id: '',
      userId: 'mentor-1',
      dailyAvailableMinutes: MENTOR_PROFILE_DEFAULTS.DAILY_AVAILABLE_MINUTES,
      isOnline: MENTOR_PROFILE_DEFAULTS.IS_ONLINE,
      operatingHours: {
        start: MENTOR_PROFILE_DEFAULTS.OPERATING_HOURS_START,
        end: MENTOR_PROFILE_DEFAULTS.OPERATING_HOURS_END,
        timezone: MENTOR_PROFILE_DEFAULTS.OPERATING_HOURS_TIMEZONE,
      },
    });
  });
});
