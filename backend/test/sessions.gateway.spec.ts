import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Server, Socket } from 'socket.io';
import { SessionsGateway } from '../src/modules/sessions/gateways/sessions.gateway.js';
import type { AuthService } from '../src/modules/auth/services/auth.service.js';
import type { SessionsService } from '../src/modules/sessions/services/sessions.service.js';
import type { TicketsService } from '../src/modules/tickets/services/tickets.service.js';
import type { UsersService } from '../src/modules/users/services/users.service.js';
import { AppException, ErrorCode } from '../src/common/exceptions/app.exception.js';
import { USER_ROLES } from '../src/common/constants/roles.constants.js';
import type { WebRtcSignal } from '../src/modules/sessions/types/webrtc-signal.type.js';

const STUDENT_ID = 'student-1';
const MENTOR_ID = 'mentor-1';
const SESSION_ID = 'session-1';
const TICKET_ID = 'ticket-1';

const activeStudent = { id: STUDENT_ID, role: USER_ROLES.STUDENT };
const activeMentor = { id: MENTOR_ID, role: USER_ROLES.MENTOR };

function makeSocket() {
  const roomEmit = vi.fn();
  const socket = {
    id: 'socket-1',
    data: {} as Record<string, unknown>,
    handshake: {
      auth: { token: 'Bearer valid-token' },
      headers: {} as Record<string, string>,
    },
    join: vi.fn(),
    leave: vi.fn(),
    disconnect: vi.fn(),
    to: vi.fn().mockReturnValue({ emit: roomEmit }),
  };
  return { socket, roomEmit };
}

describe('SessionsGateway socket authorization', () => {
  const authService = { validateToken: vi.fn() };
  const sessionsService = {
    assertParticipant: vi.fn(),
    clearEmptySession: vi.fn(),
    recordEmptySession: vi.fn(),
  };
  const ticketsService = { assertCanJoinTicketRoom: vi.fn() };
  const usersService = { updateOnlineStatus: vi.fn() };
  let gateway: SessionsGateway;

  beforeEach(() => {
    vi.clearAllMocks();
    gateway = new SessionsGateway(
      authService as unknown as AuthService,
      sessionsService as unknown as SessionsService,
      ticketsService as unknown as TicketsService,
      usersService as unknown as UsersService,
    );
    sessionsService.clearEmptySession.mockResolvedValue(undefined);
    sessionsService.recordEmptySession.mockResolvedValue(undefined);
    usersService.updateOnlineStatus.mockResolvedValue(undefined);
  });

  describe('handleConnection', () => {
    it('authenticates valid tokens, stores the user, and joins only the user room', async () => {
      const { socket } = makeSocket();
      authService.validateToken.mockResolvedValue(activeStudent);

      await gateway.handleConnection(socket as unknown as Socket);

      expect(authService.validateToken).toHaveBeenCalledWith('valid-token');
      expect(socket.data.user).toBe(activeStudent);
      expect(socket.join).toHaveBeenCalledTimes(1);
      expect(socket.join).toHaveBeenCalledWith(`user_${STUDENT_ID}`);
      expect(usersService.updateOnlineStatus).toHaveBeenCalledWith(STUDENT_ID, true);
      expect(socket.disconnect).not.toHaveBeenCalled();
    });

    it('disconnects sockets without a token', async () => {
      const { socket } = makeSocket();
      socket.handshake.auth.token = '';

      await gateway.handleConnection(socket as unknown as Socket);

      expect(authService.validateToken).not.toHaveBeenCalled();
      expect(socket.disconnect).toHaveBeenCalledWith(true);
      expect(socket.join).not.toHaveBeenCalled();
      expect(usersService.updateOnlineStatus).not.toHaveBeenCalled();
    });

    it('disconnects sockets whose token is invalid or suspended', async () => {
      const { socket } = makeSocket();
      authService.validateToken.mockResolvedValue(null);

      await gateway.handleConnection(socket as unknown as Socket);

      expect(socket.disconnect).toHaveBeenCalledWith(true);
      expect(socket.data.user).toBeUndefined();
      expect(socket.join).not.toHaveBeenCalled();
    });

    it('disconnects sockets when token validation throws', async () => {
      const { socket } = makeSocket();
      authService.validateToken.mockRejectedValue(new Error('jwt failure'));

      await gateway.handleConnection(socket as unknown as Socket);

      expect(socket.disconnect).toHaveBeenCalledWith(true);
      expect(socket.join).not.toHaveBeenCalled();
    });
  });

  describe('joinUser', () => {
    it('joins only the authenticated caller user room', () => {
      const { socket } = makeSocket();
      socket.data.user = activeStudent;

      const result = gateway.handleJoinUser(socket as unknown as Socket);

      expect(socket.join).toHaveBeenCalledWith(`user_${STUDENT_ID}`);
      expect(result).toEqual({ event: 'joinedUser', data: STUDENT_ID });
    });

    it('disconnects unauthenticated sockets', () => {
      const { socket } = makeSocket();

      const result = gateway.handleJoinUser(socket as unknown as Socket);

      expect(socket.disconnect).toHaveBeenCalledWith(true);
      expect(socket.join).not.toHaveBeenCalled();
      expect(result).toEqual({ event: 'joinedUser', data: null });
    });
  });

  describe('joinSession', () => {
    it('joins the session room only after participant authorization', async () => {
      const { socket, roomEmit } = makeSocket();
      socket.data.user = activeStudent;
      sessionsService.assertParticipant.mockResolvedValue({ id: SESSION_ID });

      const result = await gateway.handleJoinSession(
        socket as unknown as Socket,
        SESSION_ID,
      );

      expect(sessionsService.assertParticipant).toHaveBeenCalledWith(
        SESSION_ID,
        STUDENT_ID,
      );
      expect(socket.join).toHaveBeenCalledWith(`session_${SESSION_ID}`);
      expect(socket.data.activeSessionId).toBe(SESSION_ID);
      expect(roomEmit).toHaveBeenCalledWith('peer_rejoined', {
        userId: STUDENT_ID,
      });
      expect(sessionsService.clearEmptySession).toHaveBeenCalledWith(SESSION_ID);
      expect(result).toEqual({ event: 'joined', data: SESSION_ID });
    });

    it('rejects non-participants without joining the room', async () => {
      const { socket } = makeSocket();
      socket.data.user = activeMentor;
      sessionsService.assertParticipant.mockRejectedValue(
        new AppException(ErrorCode.FORBIDDEN, 'Forbidden'),
      );

      await expect(
        gateway.handleJoinSession(socket as unknown as Socket, SESSION_ID),
      ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

      expect(socket.join).not.toHaveBeenCalled();
      expect(socket.data.activeSessionId).toBeUndefined();
    });

    it('disconnects unauthenticated sockets before checking participation', async () => {
      const { socket } = makeSocket();

      const result = await gateway.handleJoinSession(
        socket as unknown as Socket,
        SESSION_ID,
      );

      expect(socket.disconnect).toHaveBeenCalledWith(true);
      expect(sessionsService.assertParticipant).not.toHaveBeenCalled();
      expect(socket.join).not.toHaveBeenCalled();
      expect(result).toEqual({ event: 'joined', data: null });
    });
  });

  describe('joinTicket', () => {
    it('joins the ticket room after ticket access authorization', async () => {
      const { socket } = makeSocket();
      socket.data.user = activeMentor;
      ticketsService.assertCanJoinTicketRoom.mockResolvedValue({ id: TICKET_ID });

      const result = await gateway.handleJoinTicket(
        socket as unknown as Socket,
        TICKET_ID,
      );

      expect(ticketsService.assertCanJoinTicketRoom).toHaveBeenCalledWith(TICKET_ID, {
        id: MENTOR_ID,
        role: USER_ROLES.MENTOR,
      });
      expect(socket.join).toHaveBeenCalledWith(`ticket_${TICKET_ID}`);
      expect(result).toEqual({ event: 'joinedTicket', data: TICKET_ID });
    });

    it('rejects unauthorized ticket rooms without joining', async () => {
      const { socket } = makeSocket();
      socket.data.user = activeStudent;
      ticketsService.assertCanJoinTicketRoom.mockRejectedValue(
        new AppException(ErrorCode.FORBIDDEN, 'Forbidden'),
      );

      await expect(
        gateway.handleJoinTicket(socket as unknown as Socket, TICKET_ID),
      ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

      expect(socket.join).not.toHaveBeenCalled();
    });

    it('disconnects unauthenticated sockets before checking ticket access', async () => {
      const { socket } = makeSocket();

      const result = await gateway.handleJoinTicket(
        socket as unknown as Socket,
        TICKET_ID,
      );

      expect(socket.disconnect).toHaveBeenCalledWith(true);
      expect(ticketsService.assertCanJoinTicketRoom).not.toHaveBeenCalled();
      expect(result).toEqual({ event: 'joinedTicket', data: null });
    });
  });

  describe('webrtc_signal', () => {
    const signals: WebRtcSignal[] = [
      {
        type: 'offer',
        sdp: { type: 'offer', sdp: 'offer-sdp' },
      },
      {
        type: 'answer',
        sdp: { type: 'answer', sdp: 'answer-sdp' },
      },
      {
        type: 'candidate',
        candidate: { candidate: 'candidate:1', sdpMid: '0', sdpMLineIndex: 0 },
      },
    ];

    it.each(signals)(
      'relays $type signals to the session room with the authenticated sender id',
      async (data) => {
        const { socket, roomEmit } = makeSocket();
        socket.data.user = activeStudent;
        sessionsService.assertParticipant.mockResolvedValue({ id: SESSION_ID });

        await gateway.handleWebRtcSignal(socket as unknown as Socket, {
          sessionId: SESSION_ID,
          data,
        });

        expect(sessionsService.assertParticipant).toHaveBeenCalledWith(
          SESSION_ID,
          STUDENT_ID,
        );
        expect(socket.to).toHaveBeenCalledWith(`session_${SESSION_ID}`);
        expect(socket.to).not.toHaveBeenCalledWith(`ticket_${TICKET_ID}`);
        expect(roomEmit).toHaveBeenCalledWith('webrtc_signal', {
          senderId: STUDENT_ID,
          data,
        });
        expect(roomEmit).toHaveBeenCalledTimes(1);
      },
    );

    it('rejects signals from non-participants without relaying', async () => {
      const { socket, roomEmit } = makeSocket();
      socket.data.user = activeMentor;
      sessionsService.assertParticipant.mockRejectedValue(
        new AppException(ErrorCode.FORBIDDEN, 'Forbidden'),
      );

      await expect(
        gateway.handleWebRtcSignal(socket as unknown as Socket, {
          sessionId: SESSION_ID,
          data: signals[0],
        }),
      ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });

      expect(sessionsService.assertParticipant).toHaveBeenCalledWith(
        SESSION_ID,
        MENTOR_ID,
      );
      expect(socket.to).not.toHaveBeenCalled();
      expect(roomEmit).not.toHaveBeenCalled();
    });

    it('disconnects unauthenticated sockets before validating or relaying signals', async () => {
      const { socket, roomEmit } = makeSocket();

      await gateway.handleWebRtcSignal(socket as unknown as Socket, {
        sessionId: SESSION_ID,
        data: signals[0],
      });

      expect(socket.disconnect).toHaveBeenCalledWith(true);
      expect(sessionsService.assertParticipant).not.toHaveBeenCalled();
      expect(socket.to).not.toHaveBeenCalled();
      expect(roomEmit).not.toHaveBeenCalled();
    });

    it('ignores malformed signal payloads', async () => {
      const { socket, roomEmit } = makeSocket();
      socket.data.user = activeStudent;

      for (const payload of [
        undefined,
        {},
        { sessionId: '', data: signals[0] },
        { sessionId: SESSION_ID, data: { type: 'unknown' } },
        { sessionId: SESSION_ID, data: { type: 'offer', sdp: null } },
        { sessionId: SESSION_ID, data: { type: 'candidate', candidate: null } },
      ]) {
        await gateway.handleWebRtcSignal(
          socket as unknown as Socket,
          payload as never,
        );
      }

      expect(sessionsService.assertParticipant).not.toHaveBeenCalled();
      expect(socket.to).not.toHaveBeenCalled();
      expect(roomEmit).not.toHaveBeenCalled();
    });
  });

  it('does not expose the removed unpersisted socket sendMessage path', () => {
    expect('handleSendMessage' in gateway).toBe(false);
  });

  it('broadcasts persisted message DTOs as receiveMessage to the session room', () => {
    const emit = vi.fn();
    const to = vi.fn().mockReturnValue({ emit });
    gateway.server = { to } as unknown as Server;
    const message = {
      id: 'message-1',
      sessionId: SESSION_ID,
      senderId: STUDENT_ID,
      messageText: 'Hello mentor',
      sentAt: '2026-01-01T00:00:00.000Z',
      readStatus: false,
      clientMessageId: 'client-message-1',
    };

    gateway.emitNewMessage(SESSION_ID, message);

    expect(to).toHaveBeenCalledWith(`session_${SESSION_ID}`);
    expect(emit).toHaveBeenCalledWith('receiveMessage', message);
    expect(emit).toHaveBeenCalledTimes(1);
  });

  it('records an empty session when the last socket leaves the session room', async () => {
    const { socket } = makeSocket();
    socket.data.user = activeStudent;
    socket.data.activeSessionId = SESSION_ID;
    const fetchSockets = vi.fn().mockResolvedValue([]);
    gateway.server = {
      in: vi.fn().mockReturnValue({ fetchSockets }),
    } as unknown as Server;

    const result = await gateway.handleLeaveSession(
      socket as unknown as Socket,
      SESSION_ID,
    );

    expect(socket.leave).toHaveBeenCalledWith(`session_${SESSION_ID}`);
    expect(socket.data.activeSessionId).toBeUndefined();
    expect(gateway.server.in).toHaveBeenCalledWith(`session_${SESSION_ID}`);
    expect(sessionsService.recordEmptySession).toHaveBeenCalledWith(SESSION_ID);
    expect(result).toEqual({ event: 'left', data: SESSION_ID });
  });

  it('marks authenticated users offline and records abandoned session rooms on disconnect', async () => {
    const { socket } = makeSocket();
    socket.data.user = activeStudent;
    socket.data.activeSessionId = SESSION_ID;
    const fetchSockets = vi.fn().mockResolvedValue([]);
    gateway.server = {
      in: vi.fn().mockReturnValue({ fetchSockets }),
    } as unknown as Server;

    await gateway.handleDisconnect(socket as unknown as Socket);

    expect(sessionsService.recordEmptySession).toHaveBeenCalledWith(SESSION_ID);
    expect(usersService.updateOnlineStatus).toHaveBeenCalledWith(STUDENT_ID, false);
  });
});
