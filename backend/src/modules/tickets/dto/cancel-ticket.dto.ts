import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { TICKET_STATUS, TICKET_VALIDATION_MESSAGES } from '../constants/tickets.constants.js';

export class CancelTicketDto {
  @IsString()
  @IsNotEmpty({ message: TICKET_VALIDATION_MESSAGES.STATUS_REQUIRED })
  @IsIn([TICKET_STATUS.CANCELLED], {
    message: TICKET_VALIDATION_MESSAGES.CANCELLED_ONLY,
  })
  status: typeof TICKET_STATUS.CANCELLED;

  @IsOptional()
  @IsString()
  feedback_note?: string;
}
