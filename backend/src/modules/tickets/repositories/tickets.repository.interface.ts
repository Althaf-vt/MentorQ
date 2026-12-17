import {
  TicketModel,
  CreateTicketInput,
  TicketStatusHistoryItem,
} from '../types/ticket.type.js';
import type { TicketStatusType } from '../constants/tickets.constants.js';

export const TICKETS_REPOSITORY = Symbol('TICKETS_REPOSITORY');

export interface ITicketsRepository {
  create(input: CreateTicketInput): Promise<TicketModel>;
  findById(id: string): Promise<TicketModel | null>;
  findPendingPool(): Promise<TicketModel[]>;
  findByStudentId(studentId: string): Promise<TicketModel[]>;
  findByMentorId(mentorId: string): Promise<TicketModel[]>;
  claimTicket(
    id: string,
    mentorId: string,
    historyEntry: TicketStatusHistoryItem,
  ): Promise<TicketModel | null>;
  resolveTicketWithGuidance(
    id: string,
    guidanceMessage: string,
    historyEntry: TicketStatusHistoryItem,
    allowedFromStatuses: readonly TicketStatusType[],
  ): Promise<TicketModel | null>;
  transitionTicketStatus(
    id: string,
    status: TicketStatusType,
    allowedFromStatuses: readonly TicketStatusType[],
    historyEntry?: TicketStatusHistoryItem,
  ): Promise<TicketModel | null>;
  countPending(): Promise<number>;
  getQueuePosition(ticketId: string): Promise<number>;
}
