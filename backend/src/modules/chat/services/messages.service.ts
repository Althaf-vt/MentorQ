import { Injectable, Inject } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  MESSAGES_REPOSITORY,
  type IMessagesRepository,
} from '../repositories/messages.repository.interface.js';
import { SessionsService } from '../../sessions/services/sessions.service.js';
import { CHAT_EVENTS, ChatMessageSentEvent } from '../events/chat.events.js';
import { MessageDtoMapper } from '../mappers/message.dto-mapper.js';
import { MessageModel } from '../types/message.type.js';

@Injectable()
export class MessagesService {
  constructor(
    @Inject(MESSAGES_REPOSITORY)
    private readonly messagesRepository: IMessagesRepository,
    private readonly sessionsService: SessionsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async sendMessage(
    sessionId: string,
    senderId: string,
    text: string,
    clientMessageId?: string,
  ): Promise<MessageModel> {
    await this.sessionsService.assertParticipant(sessionId, senderId);

    const message = await this.messagesRepository.create({
      sessionId,
      senderId,
      messageText: text,
      sentAt: new Date(),
      clientMessageId,
    });

    // Broadcast the persisted message DTO via domain event (decoupled from WebSocket gateway)
    this.eventEmitter.emit(
      CHAT_EVENTS.MESSAGE_SENT,
      new ChatMessageSentEvent(
        sessionId,
        MessageDtoMapper.toResponseDto(message),
      ),
    );

    return message;
  }

  async getSessionMessages(
    sessionId: string,
    userId: string,
  ): Promise<MessageModel[]> {
    await this.sessionsService.assertParticipant(sessionId, userId);
    return this.messagesRepository.findBySession(sessionId);
  }

  async markAsRead(sessionId: string, userId: string): Promise<number> {
    await this.sessionsService.assertParticipant(sessionId, userId);
    return this.messagesRepository.markAsRead(sessionId, userId);
  }
}
