import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Ticket, TicketDocument } from '../schemas/ticket.schema.js';
import { ITicketsRepository } from './tickets.repository.interface.js';
import {
  TicketModel,
  CreateTicketInput,
  TicketStatusHistoryItem,
} from '../types/ticket.type.js';
import { TicketSchemaMapper } from './mappers/ticket.schema-mapper.js';
import {
  TICKET_DEFAULTS,
  TICKET_STATUS,
  type TicketStatusType,
} from '../constants/tickets.constants.js';

@Injectable()
export class TicketsRepository implements ITicketsRepository {
  constructor(
    @InjectModel(Ticket.name) private readonly ticketModel: Model<TicketDocument>,
  ) {}

  async create(input: CreateTicketInput): Promise<TicketModel> {
    const newTicket = new this.ticketModel({
      student_id: new Types.ObjectId(input.studentId),
      topic: input.topic,
      description: input.description,
      requested_minutes: input.requestedMinutes ?? TICKET_DEFAULTS.REQUESTED_MINUTES,
      tags: input.tags ?? [],
      scheduled_time: input.scheduledTime ?? null,
      status: TICKET_STATUS.PENDING,
      status_history: [
        { status: TICKET_STATUS.PENDING, timestamp: new Date() },
      ],
    });
    const saved = await newTicket.save();
    return TicketSchemaMapper.toDomain(saved);
  }

  async findById(id: string): Promise<TicketModel | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    const doc = await this.ticketModel.findById(id).exec();
    return doc ? TicketSchemaMapper.toDomain(doc) : null;
  }

  async findPendingPool(): Promise<TicketModel[]> {
    const docs = await this.ticketModel
      .find({
        status: TICKET_STATUS.PENDING,
        $or: [{ mentor_id: null }, { mentor_id: { $exists: false } }],
      })
      .sort({ createdAt: 1 })
      .exec();
    return TicketSchemaMapper.toDomainList(docs);
  }

  async findByStudentId(studentId: string): Promise<TicketModel[]> {
    if (!Types.ObjectId.isValid(studentId)) {
      return [];
    }
    const filter: Record<string, unknown> = {
      student_id: new Types.ObjectId(studentId),
    };
    const docs = await this.ticketModel
      .find(filter)
      .sort({ createdAt: -1 })
      .exec();
    return TicketSchemaMapper.toDomainList(docs);
  }

  async findByMentorId(mentorId: string): Promise<TicketModel[]> {
    if (!Types.ObjectId.isValid(mentorId)) {
      return [];
    }
    const filter: Record<string, unknown> = {
      mentor_id: new Types.ObjectId(mentorId),
    };
    const docs = await this.ticketModel
      .find(filter)
      .sort({ createdAt: 1 })
      .exec();
    return TicketSchemaMapper.toDomainList(docs);
  }

  async claimTicket(
    id: string,
    mentorId: string,
    historyEntry: TicketStatusHistoryItem,
  ): Promise<TicketModel | null> {
    if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(mentorId)) {
      return null;
    }
    const updated = await this.ticketModel
      .findOneAndUpdate(
        {
          _id: id,
          status: TICKET_STATUS.PENDING,
          $or: [{ mentor_id: null }, { mentor_id: { $exists: false } }],
        },
        {
          $set: {
            mentor_id: new Types.ObjectId(mentorId),
            status: TICKET_STATUS.APPROVED,
          },
          $push: { status_history: historyEntry },
        },
        { returnDocument: 'after' },
      )
      .exec();
    return updated ? TicketSchemaMapper.toDomain(updated) : null;
  }

  async resolveTicketWithGuidance(
    id: string,
    guidanceMessage: string,
    historyEntry: TicketStatusHistoryItem,
    allowedFromStatuses: readonly TicketStatusType[],
  ): Promise<TicketModel | null> {
    if (!Types.ObjectId.isValid(id) || allowedFromStatuses.length === 0) {
      return null;
    }
    const updated = await this.ticketModel
      .findOneAndUpdate(
        {
          _id: id,
          status: { $in: allowedFromStatuses },
        },
        {
          $set: {
            status: TICKET_STATUS.COMPLETED,
            guidance_message: guidanceMessage,
          },
          $push: { status_history: historyEntry },
        },
        { returnDocument: 'after' },
      )
      .exec();
    return updated ? TicketSchemaMapper.toDomain(updated) : null;
  }

  async transitionTicketStatus(
    id: string,
    status: TicketStatusType,
    allowedFromStatuses: readonly TicketStatusType[],
    historyEntry?: TicketStatusHistoryItem,
  ): Promise<TicketModel | null> {
    if (!Types.ObjectId.isValid(id) || allowedFromStatuses.length === 0) {
      return null;
    }
    const updateOps: Record<string, unknown> = {
      $set: { status },
    };
    if (historyEntry) {
      updateOps.$push = { status_history: historyEntry };
    }
    const updated = await this.ticketModel
      .findOneAndUpdate(
        { _id: id, status: { $in: allowedFromStatuses } },
        updateOps,
        { returnDocument: 'after' },
      )
      .exec();
    return updated ? TicketSchemaMapper.toDomain(updated) : null;
  }

  async countPending(): Promise<number> {
    return this.ticketModel.countDocuments({ status: TICKET_STATUS.PENDING }).exec();
  }

  async getQueuePosition(ticketId: string): Promise<number> {
    if (!Types.ObjectId.isValid(ticketId)) {
      return -1;
    }
    const ticket = await this.ticketModel.findById(ticketId).exec();
    if (!ticket || ticket.status !== TICKET_STATUS.PENDING) {
      return -1;
    }

    const count = await this.ticketModel.countDocuments({
      status: TICKET_STATUS.PENDING,
      createdAt: { $lt: ticket.createdAt },
    });
    return count + 1;
  }
}
