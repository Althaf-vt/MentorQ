import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  RefreshToken,
  RefreshTokenDocument,
} from '../schemas/refresh-token.schema.js';
import { IRefreshTokenRepository } from './refresh-token.repository.interface.js';
import {
  CreateRefreshTokenInput,
  RefreshTokenModel,
} from '../types/refresh-token.type.js';
import { RefreshTokenSchemaMapper } from './mappers/refresh-token.schema-mapper.js';

@Injectable()
export class RefreshTokenRepository implements IRefreshTokenRepository {
  constructor(
    @InjectModel(RefreshToken.name)
    private readonly refreshTokenModel: Model<RefreshTokenDocument>,
  ) {}

  async create(input: CreateRefreshTokenInput): Promise<RefreshTokenModel> {
    const created = new this.refreshTokenModel({
      token_hash: input.tokenHash,
      user_id: new Types.ObjectId(input.userId),
      expires_at: input.expiresAt,
    });
    const saved = await created.save();
    return RefreshTokenSchemaMapper.toDomain(saved);
  }

  async findByTokenHash(tokenHash: string): Promise<RefreshTokenModel | null> {
    const doc = await this.refreshTokenModel
      .findOne({ token_hash: tokenHash })
      .exec();
    return doc ? RefreshTokenSchemaMapper.toDomain(doc) : null;
  }

  async markAsRotated(
    id: string,
    replacedByTokenHash: string,
    rotatedAt: Date,
  ): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) {
      return false;
    }
    const result = await this.refreshTokenModel
      .updateOne(
        { _id: new Types.ObjectId(id), revoked_at: { $exists: false } },
        {
          $set: {
            revoked_at: rotatedAt,
            replaced_by_token_hash: replacedByTokenHash,
          },
        },
      )
      .exec();
    return result.modifiedCount > 0;
  }

  async revokeByTokenHash(tokenHash: string, revokedAt: Date): Promise<void> {
    await this.refreshTokenModel
      .updateOne(
        { token_hash: tokenHash, revoked_at: { $exists: false } },
        { $set: { revoked_at: revokedAt } },
      )
      .exec();
  }

  async revokeAllForUser(userId: string, revokedAt: Date): Promise<void> {
    if (!Types.ObjectId.isValid(userId)) {
      return;
    }
    await this.refreshTokenModel
      .updateMany(
        {
          user_id: new Types.ObjectId(userId),
          revoked_at: { $exists: false },
        },
        { $set: { revoked_at: revokedAt } },
      )
      .exec();
  }
}
