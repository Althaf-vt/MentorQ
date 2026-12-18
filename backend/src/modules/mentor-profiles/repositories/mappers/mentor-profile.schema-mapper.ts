import { Types } from 'mongoose';
import { MentorProfileDocument } from '../../schemas/mentor-profile.schema.js';
import {
  MentorProfileModel,
  MentorProfileUpdateFields,
  MentorProfileInsertFields,
  MentorProfileDefaults,
  UpdateMentorProfileInput,
} from '../../types/mentor-profile.type.js';
import { MENTOR_PROFILE_DEFAULTS } from '../../constants/mentor-profiles.constants.js';

export class MentorProfileSchemaMapper {
  static toDomain(doc: MentorProfileDocument): MentorProfileModel {
    const rawUserId = doc.user_id;
    const userId = rawUserId?.toString() ?? String(rawUserId);

    return {
      id: doc._id.toString(),
      userId,
      expertiseTags: doc.expertise_tags || [],
      dailyAvailableMinutes:
        doc.daily_available_minutes ?? MENTOR_PROFILE_DEFAULTS.DAILY_AVAILABLE_MINUTES,
      remainingMinutesToday:
        doc.remaining_minutes_today ?? MENTOR_PROFILE_DEFAULTS.REMAINING_MINUTES_TODAY,
      isOnline: doc.is_online ?? MENTOR_PROFILE_DEFAULTS.IS_ONLINE,
      ratingAvg: doc.rating_avg ?? MENTOR_PROFILE_DEFAULTS.RATING_AVG,
      operatingHours: doc.operating_hours || {
        start: MENTOR_PROFILE_DEFAULTS.OPERATING_HOURS_START,
        end: MENTOR_PROFILE_DEFAULTS.OPERATING_HOURS_END,
        timezone: MENTOR_PROFILE_DEFAULTS.OPERATING_HOURS_TIMEZONE,
      },
      createdAt: doc.created_at,
      updatedAt: doc.updated_at,
    };
  }

  static toDomainList(docs: MentorProfileDocument[]): MentorProfileModel[] {
    return docs.map((doc) => this.toDomain(doc));
  }

  static toSchemaUpdateFields(
    updateData: UpdateMentorProfileInput,
  ): MentorProfileUpdateFields {
    const fields: MentorProfileUpdateFields = {};
    if (updateData.isOnline !== undefined) fields.is_online = updateData.isOnline;
    if (updateData.dailyAvailableMinutes !== undefined) {
      fields.daily_available_minutes = updateData.dailyAvailableMinutes;
    }
    if (updateData.remainingMinutesToday !== undefined) {
      fields.remaining_minutes_today = updateData.remainingMinutesToday;
    }
    if (updateData.expertiseTags !== undefined) fields.expertise_tags = updateData.expertiseTags;
    if (updateData.operatingHours !== undefined) fields.operating_hours = updateData.operatingHours;
    if (updateData.ratingAvg !== undefined) fields.rating_avg = updateData.ratingAvg;
    return fields;
  }

  static toSchemaInsertFields(
    userId: string,
    updateData: UpdateMentorProfileInput,
    defaults: MentorProfileDefaults,
  ): MentorProfileInsertFields {
    const fields = this.toSchemaUpdateFields(updateData);

    return {
      user_id: Types.ObjectId.isValid(userId) ? new Types.ObjectId(userId) : userId,
      expertise_tags: fields.expertise_tags ?? defaults.expertiseTags,
      daily_available_minutes: fields.daily_available_minutes ?? defaults.dailyAvailableMinutes,
      remaining_minutes_today: fields.remaining_minutes_today ?? defaults.remainingMinutesToday,
      is_online: fields.is_online ?? defaults.isOnline,
      rating_avg: fields.rating_avg ?? defaults.ratingAvg,
      operating_hours: fields.operating_hours ?? defaults.operatingHours,
    };
  }
}
