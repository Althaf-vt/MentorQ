import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type RefreshTokenDocument = RefreshToken &
  Document & { created_at?: Date; updated_at?: Date };

@Schema({ timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class RefreshToken {
  @Prop({ required: true, unique: true })
  token_hash: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  user_id: Types.ObjectId;

  @Prop({ required: true })
  expires_at: Date;

  @Prop()
  revoked_at?: Date;

  @Prop()
  replaced_by_token_hash?: string;
}

export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);
RefreshTokenSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
RefreshTokenSchema.index({ user_id: 1, revoked_at: 1 });
