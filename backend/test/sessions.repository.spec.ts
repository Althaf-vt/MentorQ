import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Types } from 'mongoose';
import type { Model } from 'mongoose';
import { SessionsRepository } from '../src/modules/sessions/repositories/sessions.repository.js';
import type { SessionDocument } from '../src/modules/sessions/schemas/session.schema.js';
import { SESSION_STATUS } from '../src/modules/sessions/constants/sessions.constants.js';

function makeDoc(overrides: Record<string, unknown> = {}): SessionDocument {
  return {
    _id: new Types.ObjectId(),
    ticket_id: new Types.ObjectId(),
    mentor_id: new Types.ObjectId(),
    student_id: new Types.ObjectId(),
    started_at: new Date('2026-01-01T00:00:00Z'),
    allocated_minutes: 30,
    extended_minutes: 0,
    ended_at: null,
    actual_duration_minutes: 0,
    session_status: SESSION_STATUS.ACTIVE,
    resolution_notes: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  } as unknown as SessionDocument;
}

describe('SessionsRepository atomic completion', () => {
  const sessionId = new Types.ObjectId().toString();
  const findOneAndUpdateMock = vi.fn();
  const findByIdMock = vi.fn();
  const findOneMock = vi.fn();
  let repository: SessionsRepository;

  beforeEach(() => {
    vi.clearAllMocks();

    class FakeSessionModel {
      static findById = findByIdMock;
      static findOne = findOneMock;
      static findOneAndUpdate = findOneAndUpdateMock;
    }

    repository = new SessionsRepository(
      FakeSessionModel as unknown as Model<SessionDocument>,
    );
  });

  it('completes only sessions still ACTIVE', async () => {
    const endedAt = new Date('2026-01-01T01:00:00Z');
    const updated = makeDoc({
      _id: new Types.ObjectId(sessionId),
      session_status: SESSION_STATUS.COMPLETED,
      ended_at: endedAt,
      actual_duration_minutes: 60,
      resolution_notes: 'All good',
    });
    findOneAndUpdateMock.mockReturnValue({
      exec: vi.fn().mockResolvedValue(updated),
    });

    const result = await repository.completeIfActive(sessionId, {
      endedAt,
      actualDurationMinutes: 60,
      resolutionNotes: 'All good',
    });

    expect(result?.sessionStatus).toBe(SESSION_STATUS.COMPLETED);
    expect(result?.resolutionNotes).toBe('All good');
    expect(findOneAndUpdateMock).toHaveBeenCalledWith(
      {
        _id: sessionId,
        session_status: SESSION_STATUS.ACTIVE,
      },
      {
        $set: {
          session_status: SESSION_STATUS.COMPLETED,
          ended_at: endedAt,
          actual_duration_minutes: 60,
          resolution_notes: 'All good',
        },
      },
      { returnDocument: 'after' },
    );
  });

  it('returns null when a concurrent completion wins the race', async () => {
    findOneAndUpdateMock.mockReturnValue({
      exec: vi.fn().mockResolvedValue(null),
    });

    const result = await repository.completeIfActive(sessionId, {
      endedAt: new Date(),
      actualDurationMinutes: 10,
    });

    expect(result).toBeNull();
  });

  it('guards malformed session ids before querying', async () => {
    await expect(
      repository.findById('not-an-object-id'),
    ).resolves.toBeNull();
    await expect(
      repository.findActiveByTicketId('not-an-object-id'),
    ).resolves.toBeNull();
    await expect(
      repository.findByTicketId('not-an-object-id'),
    ).resolves.toBeNull();
    await expect(
      repository.findActiveByMentor('not-an-object-id'),
    ).resolves.toBeNull();
    await expect(
      repository.findActiveByStudent('not-an-object-id'),
    ).resolves.toBeNull();
    await expect(
      repository.completeIfActive('not-an-object-id', {
        endedAt: new Date(),
        actualDurationMinutes: 0,
      }),
    ).resolves.toBeNull();
    expect(findByIdMock).not.toHaveBeenCalled();
    expect(findOneMock).not.toHaveBeenCalled();
    expect(findOneAndUpdateMock).not.toHaveBeenCalled();
  });

  it('counts sessions without a generic query passthrough', async () => {
    const countDocumentsMock = vi.fn().mockReturnValue({
      exec: vi.fn().mockResolvedValue(4),
    });

    class FakeCountModel {
      static countDocuments = countDocumentsMock;
    }

    const countRepository = new SessionsRepository(
      FakeCountModel as unknown as Model<SessionDocument>,
    );

    await expect(countRepository.countAll()).resolves.toBe(4);
    expect(countDocumentsMock).toHaveBeenCalledWith();
  });
});
