import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { TicketsService } from '../src/modules/tickets/services/tickets.service.js';
import type { ITicketsRepository } from '../src/modules/tickets/repositories/tickets.repository.interface.js';
import type { ActorContext } from '../src/common/types/authenticated-request.type.js';
import { ErrorCode } from '../src/common/exceptions/app.exception.js';
import { USER_ROLES } from '../src/common/constants/roles.constants.js';
import {
  TICKET_ERROR_MESSAGES,
  TICKET_FEEDBACK,
  TICKET_STATUS,
} from '../src/modules/tickets/constants/tickets.constants.js';
import type { TicketModel } from '../src/modules/tickets/types/ticket.type.js';
import { TICKET_EVENTS } from '../src/modules/tickets/events/ticket.events.js';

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

const student: ActorContext = {
  id: 'student-1',
  role: USER_ROLES.STUDENT,
};
const otherStudent: ActorContext = {
  id: 'student-2',
  role: USER_ROLES.STUDENT,
};
const mentor: ActorContext = {
  id: 'mentor-1',
  role: USER_ROLES.MENTOR,
};
const otherMentor: ActorContext = {
  id: 'mentor-2',
  role: USER_ROLES.MENTOR,
};
const admin: ActorContext = {
  id: 'admin-1',
  role: USER_ROLES.ADMIN,
};

describe('TicketsService authorization and state machine', () => {
  const repository = {
    create: vi.fn(),
    findById: vi.fn(),
    findPendingPool: vi.fn(),
    findByStudentId: vi.fn(),
    findByMentorId: vi.fn(),
    claimTicket: vi.fn(),
    resolveTicketWithGuidance: vi.fn(),
    transitionTicketStatus: vi.fn(),
    countPending: vi.fn(),
    getQueuePosition: vi.fn(),
  };
  const emitMock = vi.fn();
  let service: TicketsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new TicketsService(
      repository as unknown as ITicketsRepository,
      { emit: emitMock } as unknown as EventEmitter2,
    );
  });

  it('allows owners, visible mentors, and admins to view tickets', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.APPROVED,
        mentorId: mentor.id,
      }),
    );

    await expect(service.getTicketById('ticket-1', student)).resolves.toMatchObject({
      id: 'ticket-1',
    });
    await expect(service.getTicketById('ticket-1', mentor)).resolves.toMatchObject({
      id: 'ticket-1',
    });
    await expect(service.getTicketById('ticket-1', admin)).resolves.toMatchObject({
      id: 'ticket-1',
    });

    repository.findById.mockResolvedValue(makeTicket());
    await expect(
      service.getTicketById('ticket-1', otherMentor),
    ).resolves.toMatchObject({ id: 'ticket-1' });
  });

  it('rejects unrelated users from viewing tickets', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.APPROVED,
        mentorId: mentor.id,
      }),
    );

    await expect(
      service.getTicketById('ticket-1', otherStudent),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: TICKET_ERROR_MESSAGES.FORBIDDEN_VIEW,
    });
    await expect(
      service.getTicketById('ticket-1', otherMentor),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: TICKET_ERROR_MESSAGES.FORBIDDEN_VIEW,
    });
  });

  it('restricts ticket-room access to the owner, assigned mentor, and admins', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({ status: TICKET_STATUS.PENDING }),
    );

    await expect(
      service.assertCanJoinTicketRoom('ticket-1', student),
    ).resolves.toMatchObject({ id: 'ticket-1' });
    await expect(
      service.assertCanJoinTicketRoom('ticket-1', admin),
    ).resolves.toMatchObject({ id: 'ticket-1' });
    await expect(
      service.assertCanJoinTicketRoom('ticket-1', mentor),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: TICKET_ERROR_MESSAGES.FORBIDDEN_ROOM,
    });

    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.ACTIVE,
        mentorId: mentor.id,
      }),
    );
    await expect(
      service.assertCanJoinTicketRoom('ticket-1', mentor),
    ).resolves.toMatchObject({ id: 'ticket-1' });
    await expect(
      service.assertCanJoinTicketRoom('ticket-1', otherMentor),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });
  });

  it('returns ticket not found for missing ticket ids', async () => {
    repository.findById.mockResolvedValue(null);

    await expect(
      service.getTicketById('missing', student),
    ).rejects.toMatchObject({
      code: ErrorCode.TICKET_NOT_FOUND,
      message: TICKET_ERROR_MESSAGES.NOT_FOUND,
    });
  });

  it('claims a pending ticket for a mentor and emits claimed event', async () => {
    repository.findById.mockResolvedValue(makeTicket());
    repository.claimTicket.mockResolvedValue(
      makeTicket({ status: TICKET_STATUS.APPROVED, mentorId: mentor.id }),
    );

    const result = await service.claimTicket('ticket-1', mentor);

    expect(result.status).toBe(TICKET_STATUS.APPROVED);
    expect(repository.claimTicket).toHaveBeenCalledWith(
      'ticket-1',
      mentor.id,
      expect.objectContaining({
        status: TICKET_STATUS.APPROVED,
        feedback_note: TICKET_FEEDBACK.CLAIMED_BY_MENTOR,
      }),
    );
    expect(emitMock).toHaveBeenCalledWith(
      TICKET_EVENTS.CLAIMED,
      expect.objectContaining({
        ticketId: 'ticket-1',
        studentId: student.id,
      }),
    );
  });

  it('prevents students, admins, and non-owning mentors from claiming', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.APPROVED,
        mentorId: mentor.id,
      }),
    );

    await expect(
      service.claimTicket('ticket-1', student),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: TICKET_ERROR_MESSAGES.MENTOR_ROLE_REQUIRED,
    });
    await expect(
      service.claimTicket('ticket-1', admin),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: TICKET_ERROR_MESSAGES.MENTOR_ROLE_REQUIRED,
    });
    await expect(
      service.claimTicket('ticket-1', otherMentor),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: TICKET_ERROR_MESSAGES.ASSIGNED_TO_ANOTHER_MENTOR,
    });
    expect(repository.claimTicket).not.toHaveBeenCalled();
  });

  it('returns conflict when a claim loses a race', async () => {
    repository.findById.mockResolvedValue(makeTicket());
    repository.claimTicket.mockResolvedValue(null);

    await expect(
      service.claimTicket('ticket-1', mentor),
    ).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
      message: TICKET_ERROR_MESSAGES.ALREADY_CLAIMED,
    });
    expect(emitMock).not.toHaveBeenCalled();
  });

  it('rejects claims on terminal tickets', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.COMPLETED,
        mentorId: mentor.id,
      }),
    );

    await expect(
      service.claimTicket('ticket-1', mentor),
    ).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
      message: TICKET_ERROR_MESSAGES.INVALID_TRANSITION,
    });
    expect(repository.claimTicket).not.toHaveBeenCalled();
  });

  it('allows the owning student to cancel approved tickets', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.APPROVED,
        mentorId: mentor.id,
      }),
    );
    repository.transitionTicketStatus.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.CANCELLED,
        mentorId: mentor.id,
      }),
    );

    const result = await service.cancelTicket(
      'ticket-1',
      student,
      'Changed my mind',
    );

    expect(result.status).toBe(TICKET_STATUS.CANCELLED);
    expect(repository.transitionTicketStatus).toHaveBeenCalledWith(
      'ticket-1',
      TICKET_STATUS.CANCELLED,
      [TICKET_STATUS.PENDING, TICKET_STATUS.APPROVED],
      expect.objectContaining({
        status: TICKET_STATUS.CANCELLED,
        feedback_note: 'Changed my mind',
      }),
    );
  });

  it('allows admins to cancel active tickets but rejects terminal cancellation', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.ACTIVE,
        mentorId: mentor.id,
      }),
    );
    repository.transitionTicketStatus.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.CANCELLED,
        mentorId: mentor.id,
      }),
    );

    await service.cancelTicket('ticket-1', admin);
    expect(repository.transitionTicketStatus).toHaveBeenCalledWith(
      'ticket-1',
      TICKET_STATUS.CANCELLED,
      [
        TICKET_STATUS.PENDING,
        TICKET_STATUS.APPROVED,
        TICKET_STATUS.ACTIVE,
      ],
      expect.objectContaining({ status: TICKET_STATUS.CANCELLED }),
    );

    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.COMPLETED,
        mentorId: mentor.id,
      }),
    );
    await expect(
      service.cancelTicket('ticket-1', admin),
    ).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
      message: TICKET_ERROR_MESSAGES.INVALID_TRANSITION,
    });
  });

  it('forbids unrelated students and mentors from cancelling tickets', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.APPROVED,
        mentorId: mentor.id,
      }),
    );

    await expect(
      service.cancelTicket('ticket-1', otherStudent),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: TICKET_ERROR_MESSAGES.FORBIDDEN_CANCEL,
    });
    await expect(
      service.cancelTicket('ticket-1', mentor),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: TICKET_ERROR_MESSAGES.FORBIDDEN_CANCEL,
    });
    expect(repository.transitionTicketStatus).not.toHaveBeenCalled();
  });

  it('returns conflict when an atomic transition loses a race', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.APPROVED,
        mentorId: mentor.id,
      }),
    );
    repository.transitionTicketStatus.mockResolvedValue(null);

    await expect(
      service.cancelTicket('ticket-1', student),
    ).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
      message: TICKET_ERROR_MESSAGES.INVALID_TRANSITION,
    });
  });

  it('allows the assigned mentor to resolve a ticket with guidance', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.ACTIVE,
        mentorId: mentor.id,
      }),
    );
    repository.resolveTicketWithGuidance.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.COMPLETED,
        mentorId: mentor.id,
        guidanceMessage: 'Use useEffect cleanup',
      }),
    );

    const result = await service.resolveWithGuidance(
      'ticket-1',
      mentor,
      'Use useEffect cleanup',
    );

    expect(result.status).toBe(TICKET_STATUS.COMPLETED);
    expect(repository.resolveTicketWithGuidance).toHaveBeenCalledWith(
      'ticket-1',
      'Use useEffect cleanup',
      expect.objectContaining({
        status: TICKET_STATUS.COMPLETED,
        feedback_note: TICKET_FEEDBACK.RESOLVED_WITH_GUIDANCE,
      }),
      [TICKET_STATUS.APPROVED, TICKET_STATUS.ACTIVE],
    );
    expect(emitMock).toHaveBeenCalledWith(
      TICKET_EVENTS.RESOLVED,
      expect.objectContaining({
        ticketId: 'ticket-1',
        studentId: student.id,
        mentorId: mentor.id,
      }),
    );
  });

  it('rejects resolution by non-assigned mentors and on terminal tickets', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.APPROVED,
        mentorId: mentor.id,
      }),
    );
    await expect(
      service.resolveWithGuidance('ticket-1', otherMentor, 'msg'),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: TICKET_ERROR_MESSAGES.ASSIGNED_TO_ANOTHER_MENTOR,
    });

    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.COMPLETED,
        mentorId: mentor.id,
      }),
    );
    await expect(
      service.resolveWithGuidance('ticket-1', mentor, 'msg'),
    ).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
      message: TICKET_ERROR_MESSAGES.INVALID_TRANSITION,
    });

    repository.findById.mockResolvedValue(makeTicket());
    await expect(
      service.resolveWithGuidance('ticket-1', mentor, 'msg'),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: TICKET_ERROR_MESSAGES.NOT_ASSIGNED_MENTOR,
    });
    expect(repository.resolveTicketWithGuidance).not.toHaveBeenCalled();
  });

  it('rejects starting sessions for non-mentors, other mentors, and terminal tickets', async () => {
    repository.findById.mockResolvedValue(makeTicket());
    await expect(
      service.prepareTicketForSessionStart('ticket-1', student),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: TICKET_ERROR_MESSAGES.MENTOR_ROLE_REQUIRED,
    });

    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.APPROVED,
        mentorId: mentor.id,
      }),
    );
    await expect(
      service.prepareTicketForSessionStart('ticket-1', otherMentor),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: TICKET_ERROR_MESSAGES.ASSIGNED_TO_ANOTHER_MENTOR,
    });

    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.COMPLETED,
        mentorId: mentor.id,
      }),
    );
    await expect(
      service.prepareTicketForSessionStart('ticket-1', mentor),
    ).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
      message: TICKET_ERROR_MESSAGES.INVALID_TRANSITION,
    });
    expect(repository.claimTicket).not.toHaveBeenCalled();
  });

  it('claims pending tickets when preparing them for session start', async () => {
    repository.findById.mockResolvedValue(makeTicket());
    repository.claimTicket.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.APPROVED,
        mentorId: mentor.id,
      }),
    );

    const result = await service.prepareTicketForSessionStart(
      'ticket-1',
      mentor,
    );

    expect(result.status).toBe(TICKET_STATUS.APPROVED);
    expect(repository.claimTicket).toHaveBeenCalledWith(
      'ticket-1',
      mentor.id,
      expect.objectContaining({ status: TICKET_STATUS.APPROVED }),
    );
  });

  it('returns approved assigned tickets for session start without claiming', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.APPROVED,
        mentorId: mentor.id,
      }),
    );

    const result = await service.prepareTicketForSessionStart(
      'ticket-1',
      mentor,
    );

    expect(result.status).toBe(TICKET_STATUS.APPROVED);
    expect(repository.claimTicket).not.toHaveBeenCalled();
  });

  it('returns active assigned tickets unchanged for idempotent session start', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.ACTIVE,
        mentorId: mentor.id,
      }),
    );

    const result = await service.prepareTicketForSessionStart(
      'ticket-1',
      mentor,
    );

    expect(result.status).toBe(TICKET_STATUS.ACTIVE);
    expect(repository.claimTicket).not.toHaveBeenCalled();
  });

  it('propagates claim conflicts when a pending ticket is claimed mid-start', async () => {
    repository.findById.mockResolvedValue(makeTicket());
    repository.claimTicket.mockResolvedValue(null);

    await expect(
      service.prepareTicketForSessionStart('ticket-1', mentor),
    ).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
      message: TICKET_ERROR_MESSAGES.ALREADY_CLAIMED,
    });
  });

  it('activates approved tickets and rejects terminal ticket restarts', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.APPROVED,
        mentorId: mentor.id,
      }),
    );
    repository.transitionTicketStatus.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.ACTIVE,
        mentorId: mentor.id,
      }),
    );

    const result = await service.activateTicketForSession('ticket-1');

    expect(result.status).toBe(TICKET_STATUS.ACTIVE);
    expect(repository.transitionTicketStatus).toHaveBeenCalledWith(
      'ticket-1',
      TICKET_STATUS.ACTIVE,
      [TICKET_STATUS.APPROVED],
      expect.objectContaining({ status: TICKET_STATUS.ACTIVE }),
    );

    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.ACTIVE,
        mentorId: mentor.id,
      }),
    );
    repository.transitionTicketStatus.mockClear();
    await expect(
      service.activateTicketForSession('ticket-1'),
    ).resolves.toMatchObject({ status: TICKET_STATUS.ACTIVE });
    expect(repository.transitionTicketStatus).not.toHaveBeenCalled();

    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.COMPLETED,
        mentorId: mentor.id,
      }),
    );
    await expect(
      service.activateTicketForSession('ticket-1'),
    ).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
      message: TICKET_ERROR_MESSAGES.INVALID_TRANSITION,
    });
  });

  it('completes active tickets and treats terminal tickets as already resolved', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.ACTIVE,
        mentorId: mentor.id,
      }),
    );
    repository.transitionTicketStatus.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.COMPLETED,
        mentorId: mentor.id,
      }),
    );

    const result = await service.completeTicketForSession(
      'ticket-1',
      'Done',
    );

    expect(result.status).toBe(TICKET_STATUS.COMPLETED);
    expect(repository.transitionTicketStatus).toHaveBeenCalledWith(
      'ticket-1',
      TICKET_STATUS.COMPLETED,
      [TICKET_STATUS.APPROVED, TICKET_STATUS.ACTIVE],
      expect.objectContaining({
        status: TICKET_STATUS.COMPLETED,
        feedback_note: 'Done',
      }),
    );

    repository.transitionTicketStatus.mockClear();
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.CANCELLED,
        mentorId: mentor.id,
      }),
    );
    await expect(
      service.completeTicketForSession('ticket-1'),
    ).resolves.toMatchObject({ status: TICKET_STATUS.CANCELLED });
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.COMPLETED,
        mentorId: mentor.id,
      }),
    );
    await expect(
      service.completeTicketForSession('ticket-1'),
    ).resolves.toMatchObject({ status: TICKET_STATUS.COMPLETED });
    expect(repository.transitionTicketStatus).not.toHaveBeenCalled();

    repository.findById.mockResolvedValue(makeTicket());
    await expect(
      service.completeTicketForSession('ticket-1'),
    ).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
      message: TICKET_ERROR_MESSAGES.INVALID_TRANSITION,
    });
  });

  it('authorizes queue position reads with the ticket view policy', async () => {
    repository.findById.mockResolvedValue(
      makeTicket({
        status: TICKET_STATUS.APPROVED,
        mentorId: mentor.id,
      }),
    );
    repository.getQueuePosition.mockResolvedValue(-1);

    await expect(
      service.getQueuePosition('ticket-1', student),
    ).resolves.toBe(-1);
    expect(repository.getQueuePosition).toHaveBeenCalledWith('ticket-1');

    await expect(
      service.getQueuePosition('ticket-1', otherStudent),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: TICKET_ERROR_MESSAGES.FORBIDDEN_VIEW,
    });
  });
});
