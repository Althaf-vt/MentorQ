import { describe, it, expect, vi } from 'vitest';
import { ChatEventsListener } from '../src/modules/sessions/events/chat-events.listener.js';
import type { SessionsGateway } from '../src/modules/sessions/gateways/sessions.gateway.js';
import { ChatMessageSentEvent } from '../src/modules/chat/events/chat.events.js';
import type { MessageResponseDto } from '../src/modules/chat/dto/message-response.dto.js';

describe('ChatEventsListener', () => {
  it('forwards the persisted message DTO to the session room', () => {
    const emitNewMessage = vi.fn();
    const listener = new ChatEventsListener({
      emitNewMessage,
    } as unknown as SessionsGateway);
    const message: MessageResponseDto = {
      id: 'message-1',
      sessionId: 'session-1',
      senderId: 'student-1',
      messageText: 'Hello mentor',
      sentAt: '2026-01-01T00:00:00.000Z',
      readStatus: false,
      clientMessageId: 'client-message-1',
    };

    listener.handleChatMessageSent(
      new ChatMessageSentEvent('session-1', message),
    );

    expect(emitNewMessage).toHaveBeenCalledWith('session-1', message);
    expect(emitNewMessage).toHaveBeenCalledTimes(1);
  });
});
