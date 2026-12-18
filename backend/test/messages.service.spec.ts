import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { MessagesService } from '../src/modules/chat/services/messages.service.js';
import type { IMessagesRepository } from '../src/modules/chat/repositories/messages.repository.interface.js';
import type { SessionsService } from '../src/modules/sessions/services/sessions.service.js';
import type { MessageModel } from '../src/modules/chat/types/message.type.js';
import { AppException, ErrorCode } from '../src/common/exceptions/app.exception.js';
import {
  CHAT_EVENTS,
  ChatMessageSentEvent,
} from '../src/modules/chat/events/chat.events.js';

function makeMessage(overrides: Partial<MessageModel> = {}): MessageModel {
  return {
    id: 'message-1',
    sessionId: 'session-1',
    senderId: 'student-1',
    messageText: 'Hello mentor',
    sentAt: new Date('2026-01-01T00:00:00Z'),
    readStatus: false,
    ...overrides,
  };
}

describe('MessagesService participant authorization', () => {
  const messagesRepository = {
    create: vi.fn(),
    findBySession: vi.fn(),
    markAsRead: vi.fn(),
  };
  const sessionsService = {
    assertParticipant: vi.fn(),
  };
  const emitMock = vi.fn();
  let service: MessagesService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new MessagesService(
      messagesRepository as unknown as IMessagesRepository,
      sessionsService as unknown as SessionsService,
      { emit: emitMock } as unknown as EventEmitter2,
    );
  });

  it('sends a persisted message DTO after asserting session participation', async () => {
    const message = makeMessage({ clientMessageId: 'client-message-1' });
    sessionsService.assertParticipant.mockResolvedValue({ id: 'session-1' });
    messagesRepository.create.mockResolvedValue(message);

    const result = await service.sendMessage(
      'session-1',
      'student-1',
      'Hello mentor',
      'client-message-1',
    );

    expect(result).toBe(message);
    expect(sessionsService.assertParticipant).toHaveBeenCalledWith(
      'session-1',
      'student-1',
    );
    expect(messagesRepository.create).toHaveBeenCalledWith({
      sessionId: 'session-1',
      senderId: 'student-1',
      messageText: 'Hello mentor',
      sentAt: expect.any(Date),
      clientMessageId: 'client-message-1',
    });
    expect(emitMock).toHaveBeenCalledTimes(1);
    expect(emitMock).toHaveBeenCalledWith(
      CHAT_EVENTS.MESSAGE_SENT,
      expect.any(ChatMessageSentEvent),
    );
    expect(emitMock).toHaveBeenCalledWith(
      CHAT_EVENTS.MESSAGE_SENT,
      expect.objectContaining({
        sessionId: 'session-1',
        message: expect.objectContaining({
          id: 'message-1',
          sessionId: 'session-1',
          senderId: 'student-1',
          messageText: 'Hello mentor',
          sentAt: '2026-01-01T00:00:00.000Z',
          readStatus: false,
          clientMessageId: 'client-message-1',
        }),
      }),
    );
    const event = emitMock.mock.calls[0][1] as ChatMessageSentEvent;
    expect(typeof event.message.sentAt).toBe('string');
  });

  it('rejects sending messages from non-participants', async () => {
    sessionsService.assertParticipant.mockRejectedValue(
      new AppException(
        ErrorCode.FORBIDDEN,
        'You are not a participant in this session.',
      ),
    );

    await expect(
      service.sendMessage('session-1', 'outsider-1', 'Hello mentor'),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      message: 'You are not a participant in this session.',
    });
    expect(messagesRepository.create).not.toHaveBeenCalled();
    expect(emitMock).not.toHaveBeenCalled();
  });

  it('omits clientMessageId from the emitted DTO when not provided', async () => {
    const message = makeMessage();
    sessionsService.assertParticipant.mockResolvedValue({ id: 'session-1' });
    messagesRepository.create.mockResolvedValue(message);

    await service.sendMessage('session-1', 'student-1', 'Hello mentor');

    expect(messagesRepository.create).toHaveBeenCalledWith({
      sessionId: 'session-1',
      senderId: 'student-1',
      messageText: 'Hello mentor',
      sentAt: expect.any(Date),
      clientMessageId: undefined,
    });
    const event = emitMock.mock.calls[0][1] as ChatMessageSentEvent;
    expect(event.message).not.toHaveProperty('clientMessageId');
  });

  it('lists messages only for session participants', async () => {
    const messages = [makeMessage()];
    sessionsService.assertParticipant.mockResolvedValue({ id: 'session-1' });
    messagesRepository.findBySession.mockResolvedValue(messages);

    await expect(
      service.getSessionMessages('session-1', 'student-1'),
    ).resolves.toBe(messages);
    expect(sessionsService.assertParticipant).toHaveBeenCalledWith(
      'session-1',
      'student-1',
    );
    expect(messagesRepository.findBySession).toHaveBeenCalledWith('session-1');

    sessionsService.assertParticipant.mockRejectedValue(
      new AppException(ErrorCode.FORBIDDEN, 'Forbidden'),
    );
    messagesRepository.findBySession.mockClear();

    await expect(
      service.getSessionMessages('session-1', 'outsider-1'),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });
    expect(messagesRepository.findBySession).not.toHaveBeenCalled();
  });

  it('marks messages as read only after asserting session participation', async () => {
    sessionsService.assertParticipant.mockResolvedValue({ id: 'session-1' });
    messagesRepository.markAsRead.mockResolvedValue(2);

    await expect(
      service.markAsRead('session-1', 'mentor-1'),
    ).resolves.toBe(2);
    expect(sessionsService.assertParticipant).toHaveBeenCalledWith(
      'session-1',
      'mentor-1',
    );
    expect(messagesRepository.markAsRead).toHaveBeenCalledWith(
      'session-1',
      'mentor-1',
    );

    sessionsService.assertParticipant.mockRejectedValue(
      new AppException(ErrorCode.FORBIDDEN, 'Forbidden'),
    );
    messagesRepository.markAsRead.mockClear();

    await expect(
      service.markAsRead('session-1', 'outsider-1'),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });
    expect(messagesRepository.markAsRead).not.toHaveBeenCalled();
  });
});
