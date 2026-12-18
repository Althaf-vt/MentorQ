import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Test } from '@nestjs/testing';
import {
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import request from 'supertest';
import { MessagesController } from '../src/modules/chat/controllers/messages.controller.js';
import { MessagesService } from '../src/modules/chat/services/messages.service.js';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard.js';
import { AppException, ErrorCode } from '../src/common/exceptions/app.exception.js';
import { AppExceptionFilter } from '../src/common/filters/app-exception.filter.js';
import type { MessageModel } from '../src/modules/chat/types/message.type.js';

const VALID_TOKEN = 'valid-token';
const STUDENT_ID = 'student-1';

class FakeJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: { id: string };
    }>();

    if (req.headers.authorization !== `Bearer ${VALID_TOKEN}`) {
      throw new UnauthorizedException();
    }

    req.user = { id: STUDENT_ID };
    return true;
  }
}

describe('MessagesController participant authorization', () => {
  const messagesService = {
    sendMessage: vi.fn(),
    getSessionMessages: vi.fn(),
    markAsRead: vi.fn(),
  };
  let app: INestApplication;

  beforeEach(async () => {
    vi.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      controllers: [MessagesController],
      providers: [
        {
          provide: MessagesService,
          useValue: messagesService,
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(new FakeJwtAuthGuard())
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new AppExceptionFilter());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('rejects unauthenticated message reads with 401', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/chat/session/session-1')
      .expect(401);

    expect(messagesService.getSessionMessages).not.toHaveBeenCalled();
  });

  it('rejects non-participant message reads with 403', async () => {
    messagesService.getSessionMessages.mockRejectedValue(
      new AppException(
        ErrorCode.FORBIDDEN,
        'You are not a participant in this session.',
      ),
    );

    const response = await request(app.getHttpServer())
      .get('/api/v1/chat/session/session-1')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .expect(403);

    expect(response.body.errorCode).toBe(ErrorCode.FORBIDDEN);
    expect(messagesService.getSessionMessages).toHaveBeenCalledWith(
      'session-1',
      STUDENT_ID,
    );
  });

  it('returns camelCase messages for authorized participants', async () => {
    const message: MessageModel = {
      id: 'message-1',
      sessionId: 'session-1',
      senderId: 'mentor-1',
      messageText: 'Welcome to the session',
      sentAt: new Date('2026-01-01T00:00:00Z'),
      readStatus: false,
    };
    messagesService.getSessionMessages.mockResolvedValue([message]);

    const response = await request(app.getHttpServer())
      .get('/api/v1/chat/session/session-1')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .expect(200);

    expect(response.body).toEqual([
      expect.objectContaining({
        id: 'message-1',
        sessionId: 'session-1',
        senderId: 'mentor-1',
        messageText: 'Welcome to the session',
        readStatus: false,
      }),
    ]);
    expect(messagesService.getSessionMessages).toHaveBeenCalledWith(
      'session-1',
      STUDENT_ID,
    );
  });

  it('marks messages as read for the authenticated participant', async () => {
    messagesService.markAsRead.mockResolvedValue(2);

    const response = await request(app.getHttpServer())
      .post('/api/v1/chat/session/session-1/read')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .expect(201);

    expect(response.body).toEqual({ success: true });
    expect(messagesService.markAsRead).toHaveBeenCalledWith(
      'session-1',
      STUDENT_ID,
    );
  });

  it('sends messages with optional clientMessageId and returns camelCase fields', async () => {
    const message: MessageModel = {
      id: 'message-1',
      sessionId: 'session-1',
      senderId: STUDENT_ID,
      messageText: 'Hello mentor',
      sentAt: new Date('2026-01-01T00:00:00.000Z'),
      readStatus: false,
      clientMessageId: 'client-message-1',
    };
    messagesService.sendMessage.mockResolvedValue(message);

    const response = await request(app.getHttpServer())
      .post('/api/v1/chat/session/session-1')
      .set('Authorization', `Bearer ${VALID_TOKEN}`)
      .send({
        message_text: 'Hello mentor',
        clientMessageId: 'client-message-1',
      })
      .expect(201);

    expect(messagesService.sendMessage).toHaveBeenCalledWith(
      'session-1',
      STUDENT_ID,
      'Hello mentor',
      'client-message-1',
    );
    expect(response.body).toEqual({
      id: 'message-1',
      sessionId: 'session-1',
      senderId: STUDENT_ID,
      messageText: 'Hello mentor',
      sentAt: '2026-01-01T00:00:00.000Z',
      readStatus: false,
      clientMessageId: 'client-message-1',
    });
  });
});
