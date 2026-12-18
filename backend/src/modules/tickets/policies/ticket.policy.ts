import { AppException, ErrorCode } from '../../../common/exceptions/app.exception.js';
import { USER_ROLES } from '../../../common/constants/roles.constants.js';
import type { ActorContext } from '../../../common/types/authenticated-request.type.js';
import {
  TICKET_ACTIONS,
  TICKET_ALLOWED_TRANSITIONS,
  TICKET_ERROR_MESSAGES,
  TICKET_STATUS,
  TICKET_STUDENT_CANCELLABLE_STATUSES,
  type TicketAction,
  type TicketStatusType,
} from '../constants/tickets.constants.js';
import type {
  TicketModel,
} from '../types/ticket.type.js';

export class TicketPolicy {
  static assertCanActOnTicket(
    actor: ActorContext,
    ticket: TicketModel,
    action: TicketAction,
  ): void {
    if (
      actor.role === USER_ROLES.ADMIN &&
      (action === TICKET_ACTIONS.VIEW || action === TICKET_ACTIONS.CANCEL)
    ) {
      return;
    }

    if (action === TICKET_ACTIONS.JOIN_ROOM) {
      const isOwningStudent =
        actor.role === USER_ROLES.STUDENT && ticket.studentId === actor.id;
      const isAssignedMentor =
        actor.role === USER_ROLES.MENTOR && ticket.mentorId === actor.id;

      if (
        actor.role === USER_ROLES.ADMIN ||
        isOwningStudent ||
        isAssignedMentor
      ) {
        return;
      }

      throw new AppException(
        ErrorCode.FORBIDDEN,
        TICKET_ERROR_MESSAGES.FORBIDDEN_ROOM,
      );
    }

    if (action === TICKET_ACTIONS.VIEW) {
      const isOwningStudent =
        actor.role === USER_ROLES.STUDENT && ticket.studentId === actor.id;
      const isVisibleMentor =
        actor.role === USER_ROLES.MENTOR &&
        (ticket.mentorId === actor.id ||
          ticket.status === TICKET_STATUS.PENDING);

      if (isOwningStudent || isVisibleMentor) {
        return;
      }

      throw new AppException(
        ErrorCode.FORBIDDEN,
        TICKET_ERROR_MESSAGES.FORBIDDEN_VIEW,
      );
    }

    if (action === TICKET_ACTIONS.CANCEL) {
      const canStudentCancel =
        actor.role === USER_ROLES.STUDENT &&
        ticket.studentId === actor.id &&
        TICKET_STUDENT_CANCELLABLE_STATUSES.includes(ticket.status);

      if (canStudentCancel) {
        return;
      }

      throw new AppException(
        ErrorCode.FORBIDDEN,
        TICKET_ERROR_MESSAGES.FORBIDDEN_CANCEL,
      );
    }

    if (actor.role !== USER_ROLES.MENTOR) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        TICKET_ERROR_MESSAGES.MENTOR_ROLE_REQUIRED,
      );
    }

    if (ticket.mentorId && ticket.mentorId !== actor.id) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        TICKET_ERROR_MESSAGES.ASSIGNED_TO_ANOTHER_MENTOR,
      );
    }

    if (
      action === TICKET_ACTIONS.RESOLVE &&
      ticket.mentorId !== actor.id
    ) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        TICKET_ERROR_MESSAGES.NOT_ASSIGNED_MENTOR,
      );
    }
  }

  static assertTransition(from: TicketStatusType, to: TicketStatusType): void {
    const allowed = TICKET_ALLOWED_TRANSITIONS[from];
    if (!allowed.includes(to)) {
      throw new AppException(
        ErrorCode.CONFLICT,
        TICKET_ERROR_MESSAGES.INVALID_TRANSITION,
        { from, to },
      );
    }
  }

  static getAllowedSourceStatuses(
    target: TicketStatusType,
  ): TicketStatusType[] {
    const sources: TicketStatusType[] = [];
    const statuses = Object.keys(
      TICKET_ALLOWED_TRANSITIONS,
    ) as TicketStatusType[];

    for (const from of statuses) {
      if (TICKET_ALLOWED_TRANSITIONS[from].includes(target)) {
        sources.push(from);
      }
    }

    return sources;
  }

  static getCancelSourceStatuses(actor: ActorContext): TicketStatusType[] {
    const sources = this.getAllowedSourceStatuses(TICKET_STATUS.CANCELLED);

    if (actor.role === USER_ROLES.ADMIN) {
      return sources;
    }

    if (actor.role === USER_ROLES.STUDENT) {
      return sources.filter((status) =>
        TICKET_STUDENT_CANCELLABLE_STATUSES.includes(status),
      );
    }

    return [];
  }
}
