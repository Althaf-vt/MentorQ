import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { MentorProfile, MentorProfileDocument } from '../schemas/mentor-profile.schema.js';
import { IMentorProfilesRepository } from './mentor-profiles.repository.interface.js';
import {
  MentorProfileModel,
  CreateMentorProfileInput,
  UpdateMentorProfileInput,
  MentorProfileDefaults,
} from '../types/mentor-profile.type.js';
import { DUPLICATE_KEY_ERROR_CODE } from '../constants/mentor-profiles.constants.js';
import { MentorProfileSchemaMapper } from './mappers/mentor-profile.schema-mapper.js';

@Injectable()
export class MentorProfilesRepository implements IMentorProfilesRepository {
  constructor(
    @InjectModel(MentorProfile.name) private readonly mentorProfileModel: Model<MentorProfileDocument>,
  ) {}

  private buildUserFilter(userId: string): Record<string, unknown> {
    if (Types.ObjectId.isValid(userId)) {
      return {
        $or: [
          { user_id: new Types.ObjectId(userId) },
          { user_id: userId },
        ],
      };
    }
    return { user_id: userId };
  }

  async create(profile: CreateMentorProfileInput): Promise<MentorProfileModel> {
    const newProfile = new this.mentorProfileModel({
      user_id: Types.ObjectId.isValid(profile.userId) ? new Types.ObjectId(profile.userId) : profile.userId,
      expertise_tags: profile.expertiseTags || [],
      daily_available_minutes: profile.dailyAvailableMinutes,
      remaining_minutes_today: profile.remainingMinutesToday,
      is_online: profile.isOnline ?? true,
      rating_avg: profile.ratingAvg ?? 0,
      operating_hours: profile.operatingHours,
    });
    const saved = await newProfile.save();
    return MentorProfileSchemaMapper.toDomain(saved);
  }

  async findByUserId(userId: string): Promise<MentorProfileModel | null> {
    const doc = await this.mentorProfileModel.findOne(this.buildUserFilter(userId)).exec();
    return doc ? MentorProfileSchemaMapper.toDomain(doc) : null;
  }

  async findByUserIds(userIds: string[]): Promise<MentorProfileModel[]> {
    const objectIds = userIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));

    const filter: Record<string, unknown> = {
      $or: [
        { user_id: { $in: objectIds } },
        { user_id: { $in: userIds } },
      ],
    };

    const docs = await this.mentorProfileModel.find(filter).exec();
    return MentorProfileSchemaMapper.toDomainList(docs as unknown as MentorProfileDocument[]);
  }

  async upsertProfile(
    userId: string,
    updateData: UpdateMentorProfileInput,
    defaults: MentorProfileDefaults,
  ): Promise<MentorProfileModel | null> {
    const filter = this.buildUserFilter(userId);
    const existing = await this.mentorProfileModel.findOne(filter).exec();
    const updateFields = MentorProfileSchemaMapper.toSchemaUpdateFields(updateData);
    const hasUpdates = Object.keys(updateFields).length > 0;

    if (existing) {
      if (!hasUpdates) {
        return MentorProfileSchemaMapper.toDomain(existing);
      }

      const updated = await this.mentorProfileModel
        .findByIdAndUpdate(
          existing._id,
          { $set: updateFields },
          { returnDocument: 'after', runValidators: true },
        )
        .exec();
      return updated ? MentorProfileSchemaMapper.toDomain(updated) : null;
    }

    const insertFields = MentorProfileSchemaMapper.toSchemaInsertFields(
      userId,
      updateData,
      defaults,
    );

    try {
      const created = await new this.mentorProfileModel(insertFields).save();
      return MentorProfileSchemaMapper.toDomain(created);
    } catch (error) {
      if (!this.isDuplicateKeyError(error)) {
        throw error;
      }

      // Another request created the profile between the lookup and the insert.
      if (!hasUpdates) {
        const raced = await this.mentorProfileModel.findOne(filter).exec();
        return raced ? MentorProfileSchemaMapper.toDomain(raced) : null;
      }

      const updated = await this.mentorProfileModel
        .findOneAndUpdate(
          filter,
          { $set: updateFields },
          { returnDocument: 'after', runValidators: true },
        )
        .exec();
      return updated ? MentorProfileSchemaMapper.toDomain(updated) : null;
    }
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: number }).code === DUPLICATE_KEY_ERROR_CODE
    );
  }

  async updateRating(userId: string, ratingAvg: number): Promise<void> {
    await this.mentorProfileModel.findOneAndUpdate(
      this.buildUserFilter(userId),
      { rating_avg: ratingAvg },
    ).exec();
  }

  async findAllOnline(): Promise<MentorProfileModel[]> {
    const docs = await this.mentorProfileModel.find({ is_online: true }).exec();
    return MentorProfileSchemaMapper.toDomainList(docs);
  }
}
