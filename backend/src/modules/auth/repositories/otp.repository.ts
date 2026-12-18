import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Otp, OtpDocument } from '../schemas/otp.schema.js';
import { IOtpRepository } from './otp.repository.interface.js';
import { OtpModel, OtpPurpose } from '../types/otp.type.js';
import { OtpSchemaMapper } from './mappers/otp.schema-mapper.js';
import { OTP_PURPOSES } from '../constants/auth.constants.js';

@Injectable()
export class OtpRepository implements IOtpRepository {
  constructor(
    @InjectModel(Otp.name) private readonly otpModel: Model<OtpDocument>,
  ) {}

  async upsertOtp(
    email: string,
    otpCode: string,
    expiresAt: Date,
    purpose: OtpPurpose,
  ): Promise<OtpModel> {
    const doc = await this.otpModel.findOneAndUpdate(
      this.buildLookupQuery(email, purpose),
      { $set: { otp_code: otpCode, expires_at: expiresAt, is_verified: false, purpose } },
      { upsert: true, returnDocument: 'after' },
    ).exec();
    return OtpSchemaMapper.toDomain(doc as OtpDocument)!;
  }

  async findUnconsumedOtp(
    email: string,
    otpCode: string,
    purpose: OtpPurpose,
  ): Promise<OtpModel | null> {
    const doc = await this.otpModel
      .findOne({
        ...this.buildLookupQuery(email, purpose),
        otp_code: otpCode,
        is_verified: false,
      })
      .exec();
    return OtpSchemaMapper.toDomain(doc);
  }

  async markAsVerified(otpId: string): Promise<OtpModel | null> {
    const doc = await this.otpModel.findByIdAndUpdate(
      otpId,
      { is_verified: true },
      { returnDocument: 'after' },
    ).exec();
    return OtpSchemaMapper.toDomain(doc);
  }

  private buildLookupQuery(
    email: string,
    purpose: OtpPurpose,
  ): Record<string, unknown> {
    if (purpose === OTP_PURPOSES.EMAIL_VERIFY) {
      return {
        email,
        $or: [{ purpose }, { purpose: { $exists: false } }],
      };
    }
    return { email, purpose };
  }
}
