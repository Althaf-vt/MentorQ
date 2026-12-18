import { describe, it, expect } from 'vitest';
import { TicketDtoMapper } from '../src/modules/tickets/mappers/ticket.dto-mapper.js';
import type { TicketModel } from '../src/modules/tickets/types/ticket.type.js';
import { TICKET_STATUS } from '../src/modules/tickets/constants/tickets.constants.js';

const TIMESTAMP = new Date('2026-02-01T09:30:00.000Z');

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

describe('TicketDtoMapper', () => {
  it('returns camelCase ticket fields and nested feedbackNote', () => {
    const dto = TicketDtoMapper.toResponseDto(makeTicket());

    expect(Object.keys(dto)).toEqual([
      'id',
      'studentId',
      'mentorId',
      'topic',
      'description',
      'requestedMinutes',
      'status',
      'scheduledTime',
      'actualTimeSpentMinutes',
      'tags',
      'guidanceMessage',
      'statusHistory',
      'createdAt',
      'updatedAt',
    ]);
    expect(dto.statusHistory[0]).toEqual({
      status: TICKET_STATUS.CANCELLED,
      timestamp: TIMESTAMP,
      feedbackNote: 'Rescheduled',
    });
    expect(dto.statusHistory[0]).not.toHaveProperty('feedback_note');
    expect(dto.statusHistory[1]).toEqual({
      status: TICKET_STATUS.ACTIVE,
      timestamp: TIMESTAMP,
    });
    expect(dto.statusHistory[1]).not.toHaveProperty('feedbackNote');
  });
});
