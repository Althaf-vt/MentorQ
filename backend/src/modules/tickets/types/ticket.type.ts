import type {
  TicketAction,
  TicketStatusType,
} from '../constants/tickets.constants.js';

export type { TicketAction };

export interface TicketStatusHistoryItem {
  status: TicketStatusType;
  timestamp: Date;
  feedback_note?: string;
}

export interface TicketStatusHistoryDto {
  status: TicketStatusType;
  timestamp: Date;
  feedbackNote?: string;
}

export type TicketStatusHistory = TicketStatusHistoryItem;

export interface CreateTicketInput {
  studentId: string;
  topic: string;
  description: string;
  requestedMinutes?: number;
  tags?: string[];
  scheduledTime?: Date | null;
}

export interface TicketModel {
  id: string;
  studentId: string;
  mentorId?: string | null;
  topic: string;
  description: string;
  requestedMinutes: number;
  status: TicketStatusType;
  scheduledTime?: Date | null;
  actualTimeSpentMinutes: number;
  tags: string[];
  guidanceMessage?: string | null;
  statusHistory: TicketStatusHistoryItem[];
  createdAt?: Date;
  updatedAt?: Date;
}
