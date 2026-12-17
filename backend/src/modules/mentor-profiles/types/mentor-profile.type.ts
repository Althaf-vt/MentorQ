import type { Types } from 'mongoose';

export interface OperatingHours {
  start: string;
  end: string;
  timezone: string;
}

export interface MentorProfileModel {
  id: string;
  userId: string;
  expertiseTags: string[];
  dailyAvailableMinutes: number;
  remainingMinutesToday: number;
  isOnline: boolean;
  ratingAvg: number;
  operatingHours: OperatingHours;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CreateMentorProfileInput {
  userId: string;
  expertiseTags?: string[];
  dailyAvailableMinutes?: number;
  remainingMinutesToday?: number;
  isOnline?: boolean;
  ratingAvg?: number;
  operatingHours?: OperatingHours;
}

export interface UpdateMentorProfileInput {
  isOnline?: boolean;
  dailyAvailableMinutes?: number;
  remainingMinutesToday?: number;
  expertiseTags?: string[];
  operatingHours?: OperatingHours;
  ratingAvg?: number;
}

export interface MentorProfileDefaults {
  userId: string;
  expertiseTags: string[];
  dailyAvailableMinutes: number;
  remainingMinutesToday: number;
  isOnline: boolean;
  ratingAvg: number;
  operatingHours: OperatingHours;
}

export interface MentorProfileUpdateFields {
  is_online?: boolean;
  daily_available_minutes?: number;
  remaining_minutes_today?: number;
  expertise_tags?: string[];
  operating_hours?: OperatingHours;
  rating_avg?: number;
}

export interface MentorProfileInsertFields {
  user_id: Types.ObjectId | string;
  expertise_tags: string[];
  daily_available_minutes: number;
  remaining_minutes_today: number;
  is_online: boolean;
  rating_avg: number;
  operating_hours: OperatingHours;
}
