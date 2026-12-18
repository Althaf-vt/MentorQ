import type { SessionStatusType } from '../constants/sessions.constants.js';

export interface CreateSessionInput {
  ticketId: string;
  mentorId: string;
  studentId: string;
  allocatedMinutes: number;
  startedAt?: Date;
}

export interface CompleteSessionInput {
  endedAt: Date;
  actualDurationMinutes: number;
  resolutionNotes?: string | null;
}

export interface SessionModel {
  id: string;
  ticketId: string;
  mentorId: string;
  studentId: string;
  startedAt: Date;
  allocatedMinutes: number;
  extendedMinutes: number;
  endedAt?: Date | null;
  actualDurationMinutes: number;
  sessionStatus: SessionStatusType;
  resolutionNotes?: string | null;
  lastEmptyAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}
