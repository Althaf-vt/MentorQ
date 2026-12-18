import {
  CreateRefreshTokenInput,
  RefreshTokenModel,
} from '../types/refresh-token.type.js';

export const REFRESH_TOKEN_REPOSITORY = Symbol('REFRESH_TOKEN_REPOSITORY');

export interface IRefreshTokenRepository {
  create(input: CreateRefreshTokenInput): Promise<RefreshTokenModel>;
  findByTokenHash(tokenHash: string): Promise<RefreshTokenModel | null>;
  markAsRotated(
    id: string,
    replacedByTokenHash: string,
    rotatedAt: Date,
  ): Promise<boolean>;
  revokeByTokenHash(tokenHash: string, revokedAt: Date): Promise<void>;
  revokeAllForUser(userId: string, revokedAt: Date): Promise<void>;
}
