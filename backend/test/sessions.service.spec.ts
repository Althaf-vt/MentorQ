import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { SessionsService } from '../src/modules/sessions/services/sessions.service.js';
import type { ISessionsRepository } from '../src/modules/sessions/repositories/sessions.repository.interface.js';
import type { TicketsService } from '../src/modules/tickets/services/tickets.service.js';
import type { SessionModel } from '../src/modules/sessions/types/session.type.js';
import type { TicketModel } from '../src/modules/tickets/types/ticket.type.js';
import {
  SESSION_EVENTS,
  SessionFocusStartedEvent,
} from '../src/modules/sessions/events/session-lifecycle.events.js';
import { SESSION_STATUS } from '../src/modules/sessions/constants/sessions.constants.js';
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
    complete: vi.fn(),
    count: vi.fn(),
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

  it('creates a session and activates the prepared ticket', async () => {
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
    expect(sessionsRepository.create).toHaveBeenCalledWith({
      ticketId: 'ticket-1',
      mentorId: mentor.id,
      studentId: preparedTicket.studentId,
      allocatedMinutes: preparedTicket.requestedMinutes,
      startedAt: expect.any(Date),
    });
    expect(ticketsService.activateTicketForSession).toHaveBeenCalledWith(
      'ticket-1',
    );
    expect(emitMock).toHaveBeenCalledWith(
      SESSION_EVENTS.FOCUS_STARTED,
      expect.any(SessionFocusStartedEvent),
    );
  });

  it('completes a session when the ticket is already terminal', async () => {
    sessionsRepository.findById.mockResolvedValue(makeSession());
    sessionsRepository.complete.mockResolvedValue(
      makeSession({ sessionStatus: SESSION_STATUS.COMPLETED }),
    );
    ticketsService.completeTicketForSession.mockResolvedValue(
      makeTicket({ status: TICKET_STATUS.COMPLETED }),
    );

    const result = await service.endSession(
      'session-1',
      'Resolved in chat',
      mentor.id,
    );

    expect(result.sessionStatus).toBe(SESSION_STATUS.COMPLETED);
    expect(ticketsService.completeTicketForSession).toHaveBeenCalledWith(
      'ticket-1',
      'Resolved in chat',
    );
    expect(emitMock).toHaveBeenCalledWith(
      SESSION_EVENTS.ENDED,
      expect.objectContaining({
        sessionId: 'session-1',
        resolutionNotes: 'Resolved in chat',
      }),
    );
  });
});
