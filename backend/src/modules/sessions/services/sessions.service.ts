import { Injectable, Inject, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AppException, ErrorCode } from '../../../common/exceptions/app.exception.js';
import type { ActorContext } from '../../../common/types/authenticated-request.type.js';
import {
  SESSIONS_REPOSITORY,
  type ISessionsRepository,
} from '../repositories/sessions.repository.interface.js';
import { TicketsService } from '../../tickets/services/tickets.service.js';
import { SessionModel } from '../types/session.type.js';
import { SessionSummary } from '../types/session-summary.type.js';
import {
  SESSION_EVENTS,
  SessionFocusStartedEvent,
  SessionEndedEvent,
} from '../events/session-lifecycle.events.js';
import {
  SESSION_CONFIG,
  SESSION_ENDED_BY_ROLE,
  SESSION_ERROR_MESSAGES,
  type SessionEndedByRole,
} from '../constants/sessions.constants.js';
import { SessionDtoMapper } from '../mappers/session.dto-mapper.js';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);

  constructor(
    @Inject(SESSIONS_REPOSITORY)
    private readonly sessionsRepository: ISessionsRepository,
    private readonly ticketsService: TicketsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async startSession(ticketId: string, actor: ActorContext): Promise<SessionModel> {
    const mentorId = actor.id;
    const ticket = await this.ticketsService.prepareTicketForSessionStart(
      ticketId,
      actor,
    );

    // If an active session already exists for this ticket, re-emit start and return it idempotently
    const existingSession = await this.sessionsRepository.findActiveByTicketId(ticketId);
    if (existingSession) {
      this.eventEmitter.emit(
        SESSION_EVENTS.FOCUS_STARTED,
        new SessionFocusStartedEvent({
          sessionId: existingSession.id,
          ticketId,
          studentId: existingSession.studentId,
          mentorId: existingSession.mentorId,
          startedAt: existingSession.startedAt,
          allocatedMinutes: existingSession.allocatedMinutes,
        }),
      );
      return existingSession;
    }

    await this.ticketsService.activateTicketForSession(ticketId);

    const session = await this.sessionsRepository.create({
      ticketId,
      mentorId,
      studentId: ticket.studentId,
      allocatedMinutes: ticket.requestedMinutes || SESSION_CONFIG.DEFAULT_ALLOCATED_MINUTES,
      startedAt: new Date(),
    });

    // Notify student and ticket rooms in real time via domain event
    this.eventEmitter.emit(
      SESSION_EVENTS.FOCUS_STARTED,
      new SessionFocusStartedEvent({
        sessionId: session.id,
        ticketId,
        studentId: ticket.studentId,
        mentorId,
        startedAt: session.startedAt,
        allocatedMinutes: session.allocatedMinutes,
      }),
    );

    return session;
  }

  async assertParticipant(
    sessionId: string,
    userId: string,
  ): Promise<SessionModel> {
    const session = await this.findSessionOrThrow(sessionId);
    return this.assertSessionParticipant(session, userId);
  }

  async endSession(
    sessionId: string,
    actor: ActorContext,
    resolutionNotes?: string,
  ): Promise<SessionModel> {
    const session = await this.assertParticipant(sessionId, actor.id);
    return this.completeActiveSession(session, resolutionNotes, actor.id);
  }

  private async completeActiveSession(
    session: SessionModel,
    resolutionNotes?: string,
    actorId?: string,
  ): Promise<SessionModel> {
    const endedAt = new Date();
    const actualDuration = Math.ceil(
      (endedAt.getTime() - session.startedAt.getTime()) /
        SESSION_CONFIG.MS_PER_MINUTE,
    );

    const updatedSession = await this.sessionsRepository.completeIfActive(
      session.id,
      {
        endedAt,
        actualDurationMinutes: actualDuration,
        resolutionNotes,
      },
    );

    if (!updatedSession) {
      throw new AppException(
        ErrorCode.CONFLICT,
        SESSION_ERROR_MESSAGES.NOT_ACTIVE,
      );
    }

    await this.ticketsService.completeTicketForSession(
      session.ticketId,
      resolutionNotes,
    );

    let endedByRole: SessionEndedByRole | undefined;
    if (actorId) {
      endedByRole =
        session.mentorId === actorId
          ? SESSION_ENDED_BY_ROLE.MENTOR
          : SESSION_ENDED_BY_ROLE.STUDENT;
    }

    // Notify session participants via domain event
    this.eventEmitter.emit(
      SESSION_EVENTS.ENDED,
      new SessionEndedEvent(session.id, resolutionNotes, actorId, endedByRole),
    );

    return updatedSession;
  }

  async recordEmptySession(sessionId: string): Promise<void> {
    await this.sessionsRepository.markEmpty(sessionId);
  }

  async clearEmptySession(sessionId: string): Promise<void> {
    await this.sessionsRepository.clearEmpty(sessionId);
  }

  async getActiveSessionByMentor(mentorId: string): Promise<SessionModel | null> {
    return this.sessionsRepository.findActiveByMentor(mentorId);
  }

  async getActiveSessionByStudent(studentId: string): Promise<SessionModel | null> {
    return this.sessionsRepository.findActiveByStudent(studentId);
  }

  async getSessionById(sessionId: string): Promise<SessionSummary | null> {
    const session = await this.sessionsRepository.findById(sessionId);
    if (!session) return null;
    return SessionDtoMapper.toSummary(session);
  }

  async getSessionCount(): Promise<number> {
    return this.sessionsRepository.countAll();
  }

  async getSessionByTicketId(
    ticketId: string,
    userId: string,
  ): Promise<SessionModel | null> {
    const active = await this.sessionsRepository.findActiveByTicketId(ticketId);
    if (active) {
      return this.assertSessionParticipant(active, userId);
    }
    const session = await this.sessionsRepository.findByTicketId(ticketId);
    if (!session) {
      return null;
    }
    return this.assertSessionParticipant(session, userId);
  }

  private async findSessionOrThrow(sessionId: string): Promise<SessionModel> {
    const session = await this.sessionsRepository.findById(sessionId);
    if (!session) {
      throw new AppException(
        ErrorCode.SESSION_NOT_FOUND,
        SESSION_ERROR_MESSAGES.NOT_FOUND,
      );
    }
    return session;
  }

  private assertSessionParticipant(
    session: SessionModel,
    userId: string,
  ): SessionModel {
    if (session.mentorId !== userId && session.studentId !== userId) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        SESSION_ERROR_MESSAGES.NOT_PARTICIPANT,
      );
    }
    return session;
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async handleCronStaleSessions() {
    const fifteenMinsAgo = new Date(Date.now() - SESSION_CONFIG.STALE_INACTIVITY_THRESHOLD_MS);
    const staleSessions = await this.sessionsRepository.findStaleSessions(fifteenMinsAgo);

    for (const session of staleSessions) {
      try {
        await this.completeActiveSession(
          session,
          SESSION_CONFIG.ABANDONED_REASON,
        );
        this.logger.log(`Abandoned session ${session.id} closed by Cron Job.`);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error);
        this.logger.warn(
          `Failed to close stale session ${session.id}: ${message}`,
        );
      }
    }
  }
}
