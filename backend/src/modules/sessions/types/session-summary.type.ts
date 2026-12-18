import type { SessionStatusType } from '../constants/sessions.constants.js';

export interface SessionSummary {
  id: string;
  ticketId: string;
  mentorId: string;
  studentId: string;
  sessionStatus: SessionStatusType;
  startedAt: Date;
  allocatedMinutes: number;
}
