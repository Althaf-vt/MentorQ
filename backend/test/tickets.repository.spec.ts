import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Types } from 'mongoose';
import type { Model } from 'mongoose';
import { TicketsRepository } from '../src/modules/tickets/repositories/tickets.repository.js';
import type { TicketDocument } from '../src/modules/tickets/schemas/ticket.schema.js';
import {
  TICKET_FEEDBACK,
  TICKET_STATUS,
} from '../src/modules/tickets/constants/tickets.constants.js';

function makeDoc(overrides: Record<string, unknown> = {}): TicketDocument {
  return {
    _id: new Types.ObjectId(),
    student_id: new Types.ObjectId(),
    mentor_id: null,
    topic: 'React hooks debugging',
    description: 'Detailed issue description for testing',
    requested_minutes: 30,
    status: TICKET_STATUS.PENDING,
    scheduled_time: null,
    actual_time_spent_minutes: 0,
    tags: ['react'],
    guidance_message: null,
    status_history: [],
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  } as unknown as TicketDocument;
}

describe('TicketsRepository atomic updates', () => {
  const ticketId = new Types.ObjectId().toString();
  const mentorId = new Types.ObjectId().toString();
  const findByIdMock = vi.fn();
  const findOneAndUpdateMock = vi.fn();
  const countDocumentsMock = vi.fn();
  const findMock = vi.fn();
  const saveMock = vi.fn();
  let repository: TicketsRepository;

  beforeEach(() => {
    vi.clearAllMocks();

    class FakeTicketModel {
      private readonly payload: Record<string, unknown>;

      constructor(payload: Record<string, unknown>) {
        this.payload = payload;
      }

      save() {
        return saveMock(this.payload);
      }

      static findById = findByIdMock;
      static findOneAndUpdate = findOneAndUpdateMock;
      static countDocuments = countDocumentsMock;
      static find = findMock;
    }

    repository = new TicketsRepository(
      FakeTicketModel as unknown as Model<TicketDocument>,
    );
  });

  it('claims atomically only pending unclaimed tickets', async () => {
    const updated = makeDoc({
      status: TICKET_STATUS.APPROVED,
      mentor_id: new Types.ObjectId(mentorId),
    });
    findOneAndUpdateMock.mockReturnValue({
      exec: vi.fn().mockResolvedValue(updated),
    });
    const historyEntry = {
      status: TICKET_STATUS.APPROVED,
      timestamp: new Date(),
      feedback_note: TICKET_FEEDBACK.CLAIMED_BY_MENTOR,
    };

    const result = await repository.claimTicket(
      ticketId,
      mentorId,
      historyEntry,
    );

    expect(result?.status).toBe(TICKET_STATUS.APPROVED);
    expect(result?.mentorId).toBe(mentorId);
    expect(findOneAndUpdateMock).toHaveBeenCalledWith(
      {
        _id: ticketId,
        status: TICKET_STATUS.PENDING,
        $or: [{ mentor_id: null }, { mentor_id: { $exists: false } }],
      },
      {
        $set: {
          mentor_id: expect.any(Types.ObjectId),
          status: TICKET_STATUS.APPROVED,
        },
        $push: { status_history: historyEntry },
      },
      { returnDocument: 'after' },
    );
  });

  it('returns null when a claim loses a race or ids are malformed', async () => {
    findOneAndUpdateMock.mockReturnValue({
      exec: vi.fn().mockResolvedValue(null),
    });
    const historyEntry = {
      status: TICKET_STATUS.APPROVED,
      timestamp: new Date(),
    };

    await expect(
      repository.claimTicket(ticketId, mentorId, historyEntry),
    ).resolves.toBeNull();
    await expect(
      repository.claimTicket('not-an-object-id', mentorId, historyEntry),
    ).resolves.toBeNull();
    expect(findOneAndUpdateMock).toHaveBeenCalledTimes(1);
  });

  it('transitions status only from allowed source statuses', async () => {
    const updated = makeDoc({ status: TICKET_STATUS.ACTIVE });
    findOneAndUpdateMock.mockReturnValue({
      exec: vi.fn().mockResolvedValue(updated),
    });
    const historyEntry = {
      status: TICKET_STATUS.ACTIVE,
      timestamp: new Date(),
    };

    const result = await repository.transitionTicketStatus(
      ticketId,
      TICKET_STATUS.ACTIVE,
      [TICKET_STATUS.APPROVED],
      historyEntry,
    );

    expect(result?.status).toBe(TICKET_STATUS.ACTIVE);
    expect(findOneAndUpdateMock).toHaveBeenCalledWith(
      {
        _id: ticketId,
        status: { $in: [TICKET_STATUS.APPROVED] },
      },
      {
        $set: { status: TICKET_STATUS.ACTIVE },
        $push: { status_history: historyEntry },
      },
      { returnDocument: 'after' },
    );
  });

  it('skips conditions and returns null when transition source statuses do not match', async () => {
    await expect(
      repository.transitionTicketStatus(
        ticketId,
        TICKET_STATUS.CANCELLED,
        [],
      ),
    ).resolves.toBeNull();
    expect(findOneAndUpdateMock).not.toHaveBeenCalled();

    findOneAndUpdateMock.mockReturnValue({
      exec: vi.fn().mockResolvedValue(null),
    });
    await expect(
      repository.transitionTicketStatus(
        ticketId,
        TICKET_STATUS.CANCELLED,
        [TICKET_STATUS.PENDING],
      ),
    ).resolves.toBeNull();
    expect(findOneAndUpdateMock).toHaveBeenCalledTimes(1);
  });

  it('resolves with guidance only from allowed source statuses', async () => {
    const updated = makeDoc({
      status: TICKET_STATUS.COMPLETED,
      guidance_message: 'Add cleanup returns',
    });
    findOneAndUpdateMock.mockReturnValue({
      exec: vi.fn().mockResolvedValue(updated),
    });
    const historyEntry = {
      status: TICKET_STATUS.COMPLETED,
      timestamp: new Date(),
      feedback_note: TICKET_FEEDBACK.RESOLVED_WITH_GUIDANCE,
    };

    const result = await repository.resolveTicketWithGuidance(
      ticketId,
      'Add cleanup returns',
      historyEntry,
      [TICKET_STATUS.APPROVED, TICKET_STATUS.ACTIVE],
    );

    expect(result?.status).toBe(TICKET_STATUS.COMPLETED);
    expect(result?.guidanceMessage).toBe('Add cleanup returns');
    expect(findOneAndUpdateMock).toHaveBeenCalledWith(
      {
        _id: ticketId,
        status: {
          $in: [TICKET_STATUS.APPROVED, TICKET_STATUS.ACTIVE],
        },
      },
      {
        $set: {
          status: TICKET_STATUS.COMPLETED,
          guidance_message: 'Add cleanup returns',
        },
        $push: { status_history: historyEntry },
      },
      { returnDocument: 'after' },
    );
  });

  it('returns null for malformed ticket ids without querying', async () => {
    await expect(repository.findById('not-an-object-id')).resolves.toBeNull();
    await expect(
      repository.findByStudentId('not-an-object-id'),
    ).resolves.toEqual([]);
    await expect(
      repository.findByMentorId('not-an-object-id'),
    ).resolves.toEqual([]);
    await expect(
      repository.getQueuePosition('not-an-object-id'),
    ).resolves.toBe(-1);
    expect(findByIdMock).not.toHaveBeenCalled();
    expect(findMock).not.toHaveBeenCalled();
  });
});
