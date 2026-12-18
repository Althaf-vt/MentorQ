import { describe, it, expect } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SendMessageDto } from '../src/modules/chat/dto/send-message.dto.js';
import { CHAT_CONSTANTS } from '../src/modules/chat/constants/chat.constants.js';

describe('SendMessageDto', () => {
  it('accepts an optional clientMessageId within the max length', async () => {
    const dto = plainToInstance(SendMessageDto, {
      message_text: 'Hello mentor',
      clientMessageId: 'client-message-1',
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects clientMessageId longer than the configured max', async () => {
    const dto = plainToInstance(SendMessageDto, {
      message_text: 'Hello mentor',
      clientMessageId: 'x'.repeat(
        CHAT_CONSTANTS.CLIENT_MESSAGE_ID_MAX_LENGTH + 1,
      ),
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'clientMessageId')).toBe(
      true,
    );
  });
});
