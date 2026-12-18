import type { MessageResponseDto } from '../dto/message-response.dto.js';

export class ChatMessageSentEvent {
  constructor(
    public readonly sessionId: string,
    public readonly message: MessageResponseDto,
  ) {}
}

export const CHAT_EVENTS = {
  MESSAGE_SENT: 'chat.message.sent',
} as const;
