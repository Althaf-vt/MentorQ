import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import type { TicketStatusHistory } from '../types/ticket.type.js';
import {
  TICKET_DEFAULTS,
  TICKET_STATUS,
  type TicketStatusType,
} from '../constants/tickets.constants.js';

export type TicketDocument = Ticket & Document & { createdAt: Date; updatedAt: Date };

@Schema({ timestamps: true })
export class Ticket {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  student_id: MongooseSchema.Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' })
  mentor_id: MongooseSchema.Types.ObjectId;

  @Prop({ required: true })
  topic: string;

  @Prop({ required: true })
  description: string;

  @Prop({ default: TICKET_DEFAULTS.REQUESTED_MINUTES })
  requested_minutes: number;

  @Prop({
    type: String,
    enum: Object.values(TICKET_STATUS),
    default: TICKET_STATUS.PENDING,
  })
  status: TicketStatusType;

  @Prop()
  scheduled_time: Date;

  @Prop({ default: 0 })
  actual_time_spent_minutes: number;

  @Prop([String])
  tags: string[];

  @Prop()
  guidance_message: string;

  @Prop([
    {
      status: {
        type: String,
        required: true,
        enum: Object.values(TICKET_STATUS),
      },
      timestamp: { type: Date, default: Date.now },
      feedback_note: { type: String },
    },
  ])
  status_history: TicketStatusHistory[];
}

export const TicketSchema = SchemaFactory.createForClass(Ticket);
