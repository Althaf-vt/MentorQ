import { Logger, UseGuards } from '@nestjs/common';
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import {
  isUserRoleType,
} from '../../../common/constants/roles.constants.js';
import type { ActorContext } from '../../../common/types/authenticated-request.type.js';
import { AuthService } from '../../auth/services/auth.service.js';
import { SessionsService } from '../services/sessions.service.js';
import { UsersService } from '../../users/services/users.service.js';
import { TicketsService } from '../../tickets/services/tickets.service.js';
import {
  extractSocketAuthToken,
  WsJwtGuard,
} from './guards/ws-jwt.guard.js';
import type {
  SocketAuth,
  SocketUser,
} from '../types/socket-auth.type.js';
import type {
  WebRtcSignalEvent,
  WebRtcSignalPayload,
} from '../types/webrtc-signal.type.js';
import type { MessageResponseDto } from '../../chat/dto/message-response.dto.js';
import {
  SESSIONS_SOCKET_EVENTS,
  WEBRTC_SIGNAL_TYPES,
} from '../constants/sessions.constants.js';

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
@UseGuards(WsJwtGuard)
export class SessionsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(SessionsGateway.name);

  constructor(
    private readonly authService: AuthService,
    private readonly sessionsService: SessionsService,
    private readonly ticketsService: TicketsService,
    private readonly usersService: UsersService,
  ) {}

  async handleConnection(client: Socket) {
    const token = extractSocketAuthToken(client);

    let user: SocketUser | null = null;
    try {
      user = token ? await this.authService.validateToken(token) : null;
    } catch (error) {
      this.logger.warn(
        `WebSocket authentication failed for ${client.id}: ${this.describeError(error)}`,
      );
    }

    const actor = user ? this.toActor(user) : null;
    if (!user || !actor) {
      client.disconnect(true);
      return;
    }

    client.data.user = user;
    client.join(this.userRoom(user.id));

    try {
      await this.usersService.updateOnlineStatus(user.id, true);
    } catch (error) {
      this.logger.warn(
        `Failed to mark user ${user.id} online: ${this.describeError(error)}`,
      );
    }
  }

  async handleDisconnect(client: Socket) {
    const sessionId = client.data?.activeSessionId;
    if (sessionId && this.server) {
      try {
        const room = this.sessionRoom(sessionId);
        const sockets = await this.server.in(room).fetchSockets();
        if (sockets.length === 0) {
          await this.sessionsService.recordEmptySession(sessionId);
        }
      } catch (error) {
        this.logger.warn(
          `Error handling disconnect for session ${sessionId}: ${this.describeError(error)}`,
        );
      }
    }

    const userId = client.data?.user?.id;
    if (userId) {
      try {
        await this.usersService.updateOnlineStatus(userId, false);
      } catch (error) {
        this.logger.warn(
          `Failed to mark user ${userId} offline: ${this.describeError(error)}`,
        );
      }
    }
  }

  @SubscribeMessage('joinUser')
  handleJoinUser(@ConnectedSocket() client: Socket) {
    const auth = this.requireSocketAuth(client);
    if (!auth) {
      return { event: 'joinedUser', data: null };
    }

    client.join(this.userRoom(auth.user.id));
    return { event: 'joinedUser', data: auth.user.id };
  }

  @SubscribeMessage('joinTicket')
  async handleJoinTicket(
    @ConnectedSocket() client: Socket,
    @MessageBody() ticketId: string,
  ) {
    const auth = this.requireSocketAuth(client);
    if (!auth || !ticketId) {
      return { event: 'joinedTicket', data: null };
    }

    await this.ticketsService.assertCanJoinTicketRoom(ticketId, auth.actor);
    client.join(this.ticketRoom(ticketId));
    return { event: 'joinedTicket', data: ticketId };
  }

  @SubscribeMessage('leaveTicket')
  handleLeaveTicket(
    @ConnectedSocket() client: Socket,
    @MessageBody() ticketId: string,
  ) {
    const auth = this.requireSocketAuth(client);
    if (!auth || !ticketId) {
      return { event: 'leftTicket', data: null };
    }

    client.leave(this.ticketRoom(ticketId));
    return { event: 'leftTicket', data: ticketId };
  }

  @SubscribeMessage('joinSession')
  async handleJoinSession(
    @ConnectedSocket() client: Socket,
    @MessageBody() sessionId: string,
  ) {
    const auth = this.requireSocketAuth(client);
    if (!auth || !sessionId) {
      return { event: 'joined', data: null };
    }

    await this.sessionsService.assertParticipant(sessionId, auth.user.id);

    const room = this.sessionRoom(sessionId);
    client.join(room);
    client.data.activeSessionId = sessionId;
    // Notify peers in the room so they can renegotiate WebRTC if needed
    client.to(room).emit('peer_rejoined', { userId: auth.user.id });

    try {
      await this.sessionsService.clearEmptySession(sessionId);
    } catch (error) {
      this.logger.warn(
        `Failed to clear empty state for session ${sessionId}: ${this.describeError(error)}`,
      );
    }

    return { event: 'joined', data: sessionId };
  }

  @SubscribeMessage('leaveSession')
  async handleLeaveSession(
    @ConnectedSocket() client: Socket,
    @MessageBody() sessionId: string,
  ) {
    const auth = this.requireSocketAuth(client);
    if (!auth || !sessionId) {
      return { event: 'left', data: null };
    }

    const room = this.sessionRoom(sessionId);
    client.leave(room);
    if (client.data?.activeSessionId === sessionId) {
      delete client.data.activeSessionId;
    }

    try {
      if (this.server) {
        const sockets = await this.server.in(room).fetchSockets();
        if (sockets.length === 0) {
          await this.sessionsService.recordEmptySession(sessionId);
        }
      }
    } catch (error) {
      this.logger.warn(
        `Error handling leave for session ${sessionId}: ${this.describeError(error)}`,
      );
    }

    return { event: 'left', data: sessionId };
  }

  @SubscribeMessage(SESSIONS_SOCKET_EVENTS.WEBRTC_SIGNAL)
  async handleWebRtcSignal(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: WebRtcSignalPayload,
  ) {
    const auth = this.requireSocketAuth(client);
    if (!auth || !this.isWebRtcSignalPayload(payload)) {
      return;
    }

    await this.sessionsService.assertParticipant(
      payload.sessionId,
      auth.user.id,
    );

    const signalEvent: WebRtcSignalEvent = {
      senderId: auth.user.id,
      data: payload.data,
    };
    client
      .to(this.sessionRoom(payload.sessionId))
      .emit(SESSIONS_SOCKET_EVENTS.WEBRTC_SIGNAL, signalEvent);
  }

  @SubscribeMessage('student_refused_session')
  handleStudentRefusedSession(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { ticketId: string; sessionId?: string },
  ) {
    if (payload?.sessionId) {
      client.to(this.sessionRoom(payload.sessionId)).emit('student_refused_session', payload);
    } else if (payload?.ticketId) {
      client.to(this.ticketRoom(payload.ticketId)).emit('student_refused_session', payload);
    }
  }

  // Method to broadcast focus mode launch to student and ticket rooms
  emitFocusModeStarted(payload: {
    sessionId: string;
    ticketId: string;
    studentId: string;
    mentorId: string;
    startedAt: Date;
    allocatedMinutes: number;
  }) {
    if (!this.server) return;
    const eventData = {
      event: 'focus_mode_started',
      ...payload,
    };

    this.server.to(this.ticketRoom(payload.ticketId)).emit('focus_mode_started', eventData);
    this.server.to(this.userRoom(payload.studentId)).emit('focus_mode_started', eventData);
    this.server.to(this.sessionRoom(payload.sessionId)).emit('focus_mode_started', eventData);

    // Also notify queue and session listeners
    this.emitQueueUpdate({ type: 'TICKET_ACTIVE', ticketId: payload.ticketId });
    this.emitSessionUpdate(payload.sessionId, { type: 'SESSION_STARTED', ...eventData });
  }

  emitStudentRequestedMentorship(ticketId: string) {
    if (!this.server) return;
    this.server.emit('student_requested_mentorship', { ticketId });
  }

  emitMentorClaimedTicket(studentId: string, ticketId: string) {
    if (!this.server) return;
    this.server.to(this.userRoom(studentId)).emit('mentor_claimed_ticket', { ticketId });
  }

  emitTicketResolvedWithGuidance(ticketId: string, studentId: string, mentorId: string) {
    if (!this.server) return;
    const data = { ticketId, mentorId };

    this.server.to(this.ticketRoom(ticketId)).emit('ticket_resolved_guidance', data);
    this.server.to(this.userRoom(studentId)).emit('ticket_resolved_guidance', data);

    this.emitQueueUpdate({ type: 'TICKET_COMPLETED', ticketId });
  }

  // Method to emit updates to a specific session room
  emitSessionUpdate(sessionId: string, data: Record<string, unknown>) {
    if (!this.server) return;
    this.server.to(this.sessionRoom(sessionId)).emit('sessionUpdate', data);
  }

  // Method to emit chat message to session room
  emitNewMessage(sessionId: string, message: MessageResponseDto) {
    if (!this.server) return;
    this.server
      .to(this.sessionRoom(sessionId))
      .emit(SESSIONS_SOCKET_EVENTS.RECEIVE_MESSAGE, message);
  }

  // Method to emit session completion
  emitSessionEnded(sessionId: string, resolutionNotes?: string, endedByUserId?: string, endedByRole?: string) {
    if (!this.server) return;
    const endData = { sessionId, resolutionNotes, endedByUserId, endedByRole };
    this.server.to(this.sessionRoom(sessionId)).emit('session_ended', endData);
    this.server.to(this.sessionRoom(sessionId)).emit('session_ended_by_peer', endData);
    this.emitSessionUpdate(sessionId, { type: 'SESSION_COMPLETED', ...endData });
  }

  // Method to emit queue updates
  emitQueueUpdate(data: Record<string, unknown>) {
    if (!this.server) return;
    this.server.emit('queueUpdate', data);
  }

  private requireSocketAuth(client: Socket): SocketAuth | null {
    const user = client.data?.user as SocketUser | undefined;
    if (!user) {
      client.disconnect(true);
      return null;
    }

    const actor = this.toActor(user);
    if (!actor) {
      client.disconnect(true);
      return null;
    }

    return { user, actor };
  }

  private isWebRtcSignalPayload(payload: unknown): payload is WebRtcSignalPayload {
    if (!this.isRecord(payload)) return false;
    if (
      typeof payload.sessionId !== 'string' ||
      payload.sessionId.trim().length === 0
    ) {
      return false;
    }
    if (!this.isRecord(payload.data)) return false;

    const signal = payload.data;
    if (
      signal.type === WEBRTC_SIGNAL_TYPES.OFFER ||
      signal.type === WEBRTC_SIGNAL_TYPES.ANSWER
    ) {
      return this.isRecord(signal.sdp);
    }
    if (signal.type === WEBRTC_SIGNAL_TYPES.CANDIDATE) {
      return this.isRecord(signal.candidate);
    }
    return false;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }

  private toActor(user: SocketUser): ActorContext | null {
    const role = user.role;
    if (!user.id || !isUserRoleType(role)) return null;
    return { id: user.id, role };
  }

  private userRoom(userId: string): string {
    return `user_${userId}`;
  }

  private ticketRoom(ticketId: string): string {
    return `ticket_${ticketId}`;
  }

  private sessionRoom(sessionId: string): string {
    return `session_${sessionId}`;
  }

  private describeError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
