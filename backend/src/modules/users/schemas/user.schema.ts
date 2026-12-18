import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import {
  USER_STATUS,
  type UserStatusType,
} from '../../../common/constants/user-status.constants.js';

export type UserDocument = User & Document & { created_at?: Date; updated_at?: Date };

@Schema({ timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class User {
  @Prop({ required: true, trim: true })
  full_name: string;

  @Prop({ required: true, unique: true, trim: true, lowercase: true })
  email: string;

  @Prop({ required: true })
  password_hash: string;

  @Prop({ required: true, enum: ['STUDENT', 'MENTOR', 'ADMIN'], default: 'STUDENT' })
  role: string;

  @Prop({
    type: String,
    required: true,
    enum: Object.values(USER_STATUS),
    default: USER_STATUS.ACTIVE,
  })
  status: UserStatusType;

  @Prop({ required: true, default: false })
  is_verified: boolean;

  @Prop()
  avatar_url?: string;

  @Prop()
  bio?: string;

  @Prop({ type: { linkedin: String, github: String }, required: false })
  social_links?: {
    linkedin?: string;
    github?: string;
  };

  @Prop({ default: false })
  is_online: boolean;

  @Prop({ required: true, default: 0 })
  token_version: number;

  @Prop({ type: [{ type: Types.ObjectId, ref: 'User' }], default: [] })
  favorite_mentors: Types.ObjectId[];
}

export const UserSchema = SchemaFactory.createForClass(User);
