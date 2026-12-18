import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { OTP_PURPOSES } from '../constants/auth.constants.js';
import type { OtpPurpose } from '../types/otp.type.js';

export type OtpDocument = Otp & Document & { created_at?: Date; updated_at?: Date };

@Schema({ timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class Otp {
  @Prop({ required: true, trim: true, lowercase: true })
  email: string;

  @Prop({ required: true })
  otp_code: string;

  @Prop({ required: true })
  expires_at: Date;

  @Prop({ default: false })
  is_verified: boolean;

  @Prop({
    type: String,
    required: true,
    enum: Object.values(OTP_PURPOSES),
    default: OTP_PURPOSES.EMAIL_VERIFY,
  })
  purpose: OtpPurpose;
}

export const OtpSchema = SchemaFactory.createForClass(Otp);
OtpSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
