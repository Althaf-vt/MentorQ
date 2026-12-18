import { Injectable, Inject } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AppException, ErrorCode } from '../../../common/exceptions/app.exception.js';
import type { ActorContext } from '../../../common/types/authenticated-request.type.js';
import {
  TICKETS_REPOSITORY,
  type ITicketsRepository,
} from '../repositories/tickets.repository.interface.js';
import {
  TicketModel,
  TicketStatusHistoryItem,
} from '../types/ticket.type.js';
import { CreateTicketDto } from '../dto/create-ticket.dto.js';
import {
  TICKET_EVENTS,
  TicketRequestedEvent,
  TicketClaimedEvent,
  TicketResolvedEvent,
} from '../events/ticket.events.js';
import {
  TICKET_ACTIONS,
  TICKET_ERROR_MESSAGES,
  TICKET_FEEDBACK,
  TICKET_STATUS,
  type TicketStatusType,
} from '../constants/tickets.constants.js';
import { TicketPolicy } from '../policies/ticket.policy.js';

@Injectable()
export class TicketsService {
  constructor(
    @Inject(TICKETS_REPOSITORY)
    private readonly ticketsRepository: ITicketsRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createTicket(studentId: string, data: CreateTicketDto): Promise<TicketModel> {
    const ticket = await this.ticketsRepository.create({
      studentId,
      topic: data.topic,
      description: data.description,
      requestedMinutes: data.requested_minutes,
      tags: data.tags,
    });
    this.eventEmitter.emit(
      TICKET_EVENTS.REQUESTED,
      new TicketRequestedEvent(ticket.id),
    );
    return ticket;
  }

  async getTicketById(id: string, actor: ActorContext): Promise<TicketModel> {
    const ticket = await this.findTicketOrThrow(id);
    TicketPolicy.assertCanActOnTicket(actor, ticket, TICKET_ACTIONS.VIEW);
    return ticket;
  }

  async assertCanJoinTicketRoom(
    id: string,
    actor: ActorContext,
  ): Promise<TicketModel> {
    const ticket = await this.findTicketOrThrow(id);
    TicketPolicy.assertCanActOnTicket(actor, ticket, TICKET_ACTIONS.JOIN_ROOM);
    return ticket;
  }

  async prepareTicketForSessionStart(
    id: string,
    actor: ActorContext,
  ): Promise<TicketModel> {
    const ticket = await this.findTicketOrThrow(id);
    TicketPolicy.assertCanActOnTicket(actor, ticket, TICKET_ACTIONS.START);

    if (ticket.status === TICKET_STATUS.PENDING) {
      return this.claimTicket(id, actor);
    }

    if (ticket.status === TICKET_STATUS.ACTIVE) {
      return ticket;
    }

    TicketPolicy.assertTransition(ticket.status, TICKET_STATUS.ACTIVE);

    return ticket;
  }

  async getPendingPool(): Promise<TicketModel[]> {
    return this.ticketsRepository.findPendingPool();
  }

  async claimTicket(id: string, actor: ActorContext): Promise<TicketModel> {
    const ticket = await this.findTicketOrThrow(id);
    TicketPolicy.assertCanActOnTicket(actor, ticket, TICKET_ACTIONS.CLAIM);
    TicketPolicy.assertTransition(ticket.status, TICKET_STATUS.APPROVED);

    const historyEntry: TicketStatusHistoryItem = {
      status: TICKET_STATUS.APPROVED,
      timestamp: new Date(),
      feedback_note: TICKET_FEEDBACK.CLAIMED_BY_MENTOR,
    };

    const updated = await this.ticketsRepository.claimTicket(
      id,
      actor.id,
      historyEntry,
    );
    if (!updated) {
      throw new AppException(
        ErrorCode.CONFLICT,
        TICKET_ERROR_MESSAGES.ALREADY_CLAIMED,
      );
    }

    this.eventEmitter.emit(
      TICKET_EVENTS.CLAIMED,
      new TicketClaimedEvent(updated.id, updated.studentId),
    );
    return updated;
  }

  async resolveWithGuidance(
    ticketId: string,
    actor: ActorContext,
    message: string,
  ): Promise<TicketModel> {
    const ticket = await this.findTicketOrThrow(ticketId);
    TicketPolicy.assertCanActOnTicket(actor, ticket, TICKET_ACTIONS.RESOLVE);
    TicketPolicy.assertTransition(ticket.status, TICKET_STATUS.COMPLETED);

    const historyEntry: TicketStatusHistoryItem = {
      status: TICKET_STATUS.COMPLETED,
      timestamp: new Date(),
      feedback_note: TICKET_FEEDBACK.RESOLVED_WITH_GUIDANCE,
    };
    const allowedFromStatuses = TicketPolicy.getAllowedSourceStatuses(
      TICKET_STATUS.COMPLETED,
    );

    const updated = await this.ticketsRepository.resolveTicketWithGuidance(
      ticketId,
      message,
      historyEntry,
      allowedFromStatuses,
    );
    if (!updated) {
      throw new AppException(
        ErrorCode.CONFLICT,
        TICKET_ERROR_MESSAGES.INVALID_TRANSITION,
      );
    }

    this.eventEmitter.emit(
      TICKET_EVENTS.RESOLVED,
      new TicketResolvedEvent(updated.id, updated.studentId, actor.id),
    );
    return updated;
  }

  async cancelTicket(
    id: string,
    actor: ActorContext,
    feedbackNote?: string,
  ): Promise<TicketModel> {
    const ticket = await this.findTicketOrThrow(id);
    TicketPolicy.assertCanActOnTicket(actor, ticket, TICKET_ACTIONS.CANCEL);
    TicketPolicy.assertTransition(ticket.status, TICKET_STATUS.CANCELLED);

    const historyEntry: TicketStatusHistoryItem = {
      status: TICKET_STATUS.CANCELLED,
      timestamp: new Date(),
      feedback_note: feedbackNote,
    };
    const updated = await this.ticketsRepository.transitionTicketStatus(
      id,
      TICKET_STATUS.CANCELLED,
      TicketPolicy.getCancelSourceStatuses(actor),
      historyEntry,
    );
    if (!updated) {
      throw new AppException(
        ErrorCode.CONFLICT,
        TICKET_ERROR_MESSAGES.INVALID_TRANSITION,
      );
    }
    return updated;
  }

  async activateTicketForSession(ticketId: string): Promise<TicketModel> {
    const ticket = await this.findTicketOrThrow(ticketId);
    if (ticket.status === TICKET_STATUS.ACTIVE) {
      return ticket;
    }

    return this.transitionTicketLifecycle(ticket, TICKET_STATUS.ACTIVE);
  }

  async completeTicketForSession(
    ticketId: string,
    feedbackNote?: string,
  ): Promise<TicketModel> {
    const ticket = await this.findTicketOrThrow(ticketId);
    if (
      ticket.status === TICKET_STATUS.COMPLETED ||
      ticket.status === TICKET_STATUS.CANCELLED
    ) {
      return ticket;
    }

    return this.transitionTicketLifecycle(
      ticket,
      TICKET_STATUS.COMPLETED,
      feedbackNote,
    );
  }

  async getStudentTickets(studentId: string): Promise<TicketModel[]> {
    return this.ticketsRepository.findByStudentId(studentId);
  }

  async getMentorTickets(mentorId: string): Promise<TicketModel[]> {
    return this.ticketsRepository.findByMentorId(mentorId);
  }

  async getQueuePosition(
    ticketId: string,
    actor: ActorContext,
  ): Promise<number> {
    await this.getTicketById(ticketId, actor);
    return this.ticketsRepository.getQueuePosition(ticketId);
  }

  async getPendingTicketCount(): Promise<number> {
    return this.ticketsRepository.countPending();
  }

  private async findTicketOrThrow(id: string): Promise<TicketModel> {
    const ticket = await this.ticketsRepository.findById(id);
    if (!ticket) {
      throw new AppException(
        ErrorCode.TICKET_NOT_FOUND,
        TICKET_ERROR_MESSAGES.NOT_FOUND,
      );
    }
    return ticket;
  }

  private async transitionTicketLifecycle(
    ticket: TicketModel,
    status: TicketStatusType,
    feedbackNote?: string,
  ): Promise<TicketModel> {
    TicketPolicy.assertTransition(ticket.status, status);

    const historyEntry: TicketStatusHistoryItem = {
      status,
      timestamp: new Date(),
      feedback_note: feedbackNote,
    };
    const updated = await this.ticketsRepository.transitionTicketStatus(
      ticket.id,
      status,
      TicketPolicy.getAllowedSourceStatuses(status),
      historyEntry,
    );
    if (!updated) {
      throw new AppException(
        ErrorCode.CONFLICT,
        TICKET_ERROR_MESSAGES.INVALID_TRANSITION,
      );
    }
    return updated;
  }
}
