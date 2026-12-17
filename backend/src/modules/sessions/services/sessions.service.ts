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
import { SESSION_CONFIG, SESSION_ERROR_MESSAGES } from '../constants/sessions.constants.js';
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

    const session = await this.sessionsRepository.create({
      ticketId,
      mentorId,
      studentId: ticket.studentId,
      allocatedMinutes: ticket.requestedMinutes || SESSION_CONFIG.DEFAULT_ALLOCATED_MINUTES,
      startedAt: new Date(),
    });

    await this.ticketsService.activateTicketForSession(ticketId);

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

  async endSession(sessionId: string, resolutionNotes?: string, userId?: string): Promise<SessionModel> {
    const session = await this.sessionsRepository.findById(sessionId);
    if (!session) {
      throw new AppException(ErrorCode.SESSION_NOT_FOUND, SESSION_ERROR_MESSAGES.NOT_FOUND);
    }

    const endedAt = new Date();
    const actualDuration = Math.ceil(
      (endedAt.getTime() - session.startedAt.getTime()) / (1000 * 60),
    );

    const updatedSession = await this.sessionsRepository.complete(sessionId, {
      endedAt,
      actualDurationMinutes: actualDuration,
      resolutionNotes,
    });

    if (!updatedSession) {
      throw new AppException(ErrorCode.SESSION_NOT_FOUND, SESSION_ERROR_MESSAGES.NOT_FOUND_DURING_UPDATE);
    }

    await this.ticketsService.completeTicketForSession(
      session.ticketId,
      resolutionNotes,
    );

    // Determine who initiated session completion
    let endedByRole: 'MENTOR' | 'STUDENT' | undefined;
    if (userId) {
      const mentorIdStr = session.mentorId;
      endedByRole = mentorIdStr === userId ? 'MENTOR' : 'STUDENT';
    }

    // Notify session participants via domain event
    this.eventEmitter.emit(
      SESSION_EVENTS.ENDED,
      new SessionEndedEvent(sessionId, resolutionNotes, userId, endedByRole),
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
    return {
      id: session.id,
      ticketId: session.ticketId,
      mentorId: session.mentorId,
      studentId: session.studentId,
      sessionStatus: session.sessionStatus,
      startedAt: session.startedAt,
      allocatedMinutes: session.allocatedMinutes,
    };
  }

  async getSessionCount(query: Record<string, unknown> = {}): Promise<number> {
    return this.sessionsRepository.count(query);
  }

  async getSessionByTicketId(ticketId: string): Promise<SessionModel | null> {
    const active = await this.sessionsRepository.findActiveByTicketId(ticketId);
    if (active) return active;
    return this.sessionsRepository.findByTicketId(ticketId);
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async handleCronStaleSessions() {
    const fifteenMinsAgo = new Date(Date.now() - SESSION_CONFIG.STALE_INACTIVITY_THRESHOLD_MS);
    const staleSessions = await this.sessionsRepository.findStaleSessions(fifteenMinsAgo);

    for (const session of staleSessions) {
      try {
        await this.endSession(
          session.id,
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
