import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { SessionsService } from '../src/modules/sessions/services/sessions.service.js';
import type { ISessionsRepository } from '../src/modules/sessions/repositories/sessions.repository.interface.js';
import type { TicketsService } from '../src/modules/tickets/services/tickets.service.js';
import type { SessionModel } from '../src/modules/sessions/types/session.type.js';
import type { TicketModel } from '../src/modules/tickets/types/ticket.type.js';
import { ErrorCode } from '../src/common/exceptions/app.exception.js';
import {
  SESSION_EVENTS,
  SessionFocusStartedEvent,
  SessionEndedEvent,
} from '../src/modules/sessions/events/session-lifecycle.events.js';
import {
  SESSION_ENDED_BY_ROLE,
  SESSION_ERROR_MESSAGES,
  SESSION_STATUS,
} from '../src/modules/sessions/constants/sessions.constants.js';
import { TICKET_STATUS } from '../src/modules/tickets/constants/tickets.constants.js';
import { USER_ROLES } from '../src/common/constants/roles.constants.js';
import type { ActorContext } from '../src/common/types/authenticated-request.type.js';

function makeTicket(overrides: Partial<TicketModel> = {}): TicketModel {
  return {
    id: 'ticket-1',
    studentId: 'student-1',
    mentorId: 'mentor-1',
    topic: 'React hooks debugging',
    description: 'Need help with effect cleanup',
    requestedMinutes: 30,
    status: TICKET_STATUS.APPROVED,
    scheduledTime: null,
    actualTimeSpentMinutes: 0,
    tags: ['react'],
    guidanceMessage: null,
    statusHistory: [],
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

const mentor: ActorContext = {
  id: 'mentor-1',
  role: USER_ROLES.MENTOR,
};
const student: ActorContext = {
  id: 'student-1',
  role: USER_ROLES.STUDENT,
};
const outsider: ActorContext = {
  id: 'student-2',
  role: USER_ROLES.STUDENT,
};

describe('SessionsService session lifecycle', () => {
  const sessionsRepository = {
    create: vi.fn(),
    findById: vi.fn(),
    findActiveByTicketId: vi.fn(),
    findByTicketId: vi.fn(),
    findActiveByMentor: vi.fn(),
    findActiveByStudent: vi.fn(),
    findStaleSessions: vi.fn(),
    markEmpty: vi.fn(),
    clearEmpty: vi.fn(),
    completeIfActive: vi.fn(),
    countAll: vi.fn(),
  };
  const ticketsService = {
    prepareTicketForSessionStart: vi.fn(),
    activateTicketForSession: vi.fn(),
    completeTicketForSession: vi.fn(),
  };
  const emitMock = vi.fn();
  let service: SessionsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new SessionsService(
      sessionsRepository as unknown as ISessionsRepository,
      ticketsService as unknown as TicketsService,
      { emit: emitMock } as unknown as EventEmitter2,
    );
  });

  it('returns the existing active session on repeated start for an active ticket', async () => {
    const activeTicket = makeTicket({ status: TICKET_STATUS.ACTIVE });
    const existingSession = makeSession({ sessionStatus: SESSION_STATUS.ACTIVE });
    ticketsService.prepareTicketForSessionStart.mockResolvedValue(activeTicket);
    sessionsRepository.findActiveByTicketId.mockResolvedValue(existingSession);

    const result = await service.startSession('ticket-1', mentor);

    expect(result).toBe(existingSession);
    expect(ticketsService.prepareTicketForSessionStart).toHaveBeenCalledWith(
      'ticket-1',
      mentor,
    );
    expect(sessionsRepository.create).not.toHaveBeenCalled();
    expect(ticketsService.activateTicketForSession).not.toHaveBeenCalled();
    expect(emitMock).toHaveBeenCalledWith(
      SESSION_EVENTS.FOCUS_STARTED,
      expect.any(SessionFocusStartedEvent),
    );
  });

  it('activates the prepared ticket before creating the session', async () => {
    const preparedTicket = makeTicket();

    ticketsService.prepareTicketForSessionStart.mockResolvedValue(
      preparedTicket,
    );
    sessionsRepository.findActiveByTicketId.mockResolvedValue(null);
    sessionsRepository.create.mockResolvedValue(makeSession());
    ticketsService.activateTicketForSession.mockResolvedValue(
      makeTicket({ status: TICKET_STATUS.ACTIVE }),
    );

    const result = await service.startSession('ticket-1', mentor);

    expect(result.id).toBe('session-1');
    expect(ticketsService.activateTicketForSession).toHaveBeenCalledWith(
      'ticket-1',
    );
    expect(sessionsRepository.create).toHaveBeenCalledWith({
      ticketId: 'ticket-1',
      mentorId: mentor.id,
      studentId: preparedTicket.studentId,
      allocatedMinutes: preparedTicket.requestedMinutes,
      startedAt: expect.any(Date),
    });
    expect(emitMock).toHaveBeenCalledWith(
      SESSION_EVENTS.FOCUS_STARTED,
      expect.any(SessionFocusStartedEvent),
    );
  });

  it('does not create a session when ticket activation fails', async () => {
    ticketsService.prepareTicketForSessionStart.mockResolvedValue(makeTicket());
    sessionsRepository.findActiveByTicketId.mockResolvedValue(null);
    ticketsService.activateTicketForSession.mockRejectedValue(
      new Error('activation failed'),
    );

    await expect(service.startSession('ticket-1', mentor)).rejects.toThrow(
      'activation failed',
    );
    expect(sessionsRepository.create).not.toHaveBeenCalled();
    expect(emitMock).not.toHaveBeenCalled();
  });

  it('authorizes session participants and rejects outsiders', async () => {
    sessionsRepository.findById.mockResolvedValue(makeSession());

    await expect(
      service.assertParticipant('session-1', mentor.id),
    ).resolves.toMatchObject({ id: 'session-1' });
    await expect(
      service.assertParticipant('session-1', student.id),
    ).resolves.toMatchObject({ id: 'session-1' });
    await expect(
      service.assertParticipant('session-1', outsider.id),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: SESSION_ERROR_MESSAGES.NOT_PARTICIPANT,
    });
  });

  it('returns session not found when asserting a missing session', async () => {
    sessionsRepository.findById.mockResolvedValue(null);

    await expect(
      service.assertParticipant('missing', mentor.id),
    ).rejects.toMatchObject({
      code: ErrorCode.SESSION_NOT_FOUND,
      message: SESSION_ERROR_MESSAGES.NOT_FOUND,
    });
  });

  it('checks participation when loading a session by ticket id', async () => {
    sessionsRepository.findActiveByTicketId.mockResolvedValue(makeSession());

    await expect(
      service.getSessionByTicketId('ticket-1', student.id),
    ).resolves.toMatchObject({ id: 'session-1' });
    await expect(
      service.getSessionByTicketId('ticket-1', outsider.id),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: SESSION_ERROR_MESSAGES.NOT_PARTICIPANT,
    });
  });

  it('returns null when a ticket has no session', async () => {
    sessionsRepository.findActiveByTicketId.mockResolvedValue(null);
    sessionsRepository.findByTicketId.mockResolvedValue(null);

    await expect(
      service.getSessionByTicketId('ticket-1', student.id),
    ).resolves.toBeNull();
  });

  it('ends an active session atomically and completes the ticket', async () => {
    sessionsRepository.findById.mockResolvedValue(makeSession());
    sessionsRepository.completeIfActive.mockResolvedValue(
      makeSession({
        sessionStatus: SESSION_STATUS.COMPLETED,
        endedAt: new Date(),
        actualDurationMinutes: 30,
      }),
    );
    ticketsService.completeTicketForSession.mockResolvedValue(
      makeTicket({ status: TICKET_STATUS.COMPLETED }),
    );

    const result = await service.endSession(
      'session-1',
      mentor,
      'Resolved in chat',
    );

    expect(result.sessionStatus).toBe(SESSION_STATUS.COMPLETED);
    expect(sessionsRepository.completeIfActive).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        endedAt: expect.any(Date),
        actualDurationMinutes: expect.any(Number),
        resolutionNotes: 'Resolved in chat',
      }),
    );
    expect(ticketsService.completeTicketForSession).toHaveBeenCalledWith(
      'ticket-1',
      'Resolved in chat',
    );
    expect(emitMock).toHaveBeenCalledWith(
      SESSION_EVENTS.ENDED,
      expect.any(SessionEndedEvent),
    );
    expect(emitMock).toHaveBeenCalledWith(
      SESSION_EVENTS.ENDED,
      expect.objectContaining({
        sessionId: 'session-1',
        resolutionNotes: 'Resolved in chat',
        endedByRole: SESSION_ENDED_BY_ROLE.MENTOR,
      }),
    );
  });

  it('rejects ending a session by a non-participant', async () => {
    sessionsRepository.findById.mockResolvedValue(makeSession());

    await expect(
      service.endSession('session-1', outsider, 'Not allowed'),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: SESSION_ERROR_MESSAGES.NOT_PARTICIPANT,
    });
    expect(sessionsRepository.completeIfActive).not.toHaveBeenCalled();
    expect(ticketsService.completeTicketForSession).not.toHaveBeenCalled();
    expect(emitMock).not.toHaveBeenCalled();
  });

  it('rejects double-ending a session that is no longer active', async () => {
    sessionsRepository.findById.mockResolvedValue(
      makeSession({ sessionStatus: SESSION_STATUS.COMPLETED }),
    );
    sessionsRepository.completeIfActive.mockResolvedValue(null);

    await expect(
      service.endSession('session-1', student, 'Second end'),
    ).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
      message: SESSION_ERROR_MESSAGES.NOT_ACTIVE,
    });
    expect(ticketsService.completeTicketForSession).not.toHaveBeenCalled();
    expect(emitMock).not.toHaveBeenCalled();
  });

  it('continues closing stale sessions when one completion fails', async () => {
    const first = makeSession({ id: 'session-1', endedAt: null });
    const second = makeSession({ id: 'session-2', endedAt: null });
    sessionsRepository.findStaleSessions.mockResolvedValue([first, second]);
    sessionsRepository.completeIfActive
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(
        makeSession({
          id: 'session-2',
          sessionStatus: SESSION_STATUS.COMPLETED,
        }),
      );
    ticketsService.completeTicketForSession.mockResolvedValue(
      makeTicket({ status: TICKET_STATUS.COMPLETED }),
    );

    await service.handleCronStaleSessions();

    expect(sessionsRepository.completeIfActive).toHaveBeenCalledTimes(2);
    expect(ticketsService.completeTicketForSession).toHaveBeenCalledTimes(1);
  });
});
