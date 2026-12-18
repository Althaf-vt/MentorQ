import { Injectable, Inject } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import {
  AppException,
  ErrorCode,
} from '../../../common/exceptions/app.exception.js';
import { AUTH_CONFIG, AUTH_ERROR_MESSAGES } from '../constants/auth.constants.js';
import {
  REFRESH_TOKEN_REPOSITORY,
  type IRefreshTokenRepository,
} from '../repositories/refresh-token.repository.interface.js';
import {
  IssuedRefreshToken,
  RefreshTokenModel,
  RotatedRefreshToken,
} from '../types/refresh-token.type.js';

@Injectable()
export class RefreshTokenService {
  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORY)
    private readonly refreshTokenRepository: IRefreshTokenRepository,
  ) {}

  async issueRefreshToken(userId: string): Promise<IssuedRefreshToken> {
    const next = this.generateToken();
    await this.refreshTokenRepository.create({
      userId,
      tokenHash: this.hashToken(next.token),
      expiresAt: next.expiresAt,
    });
    return next;
  }

  async rotateRefreshToken(rawToken: string): Promise<RotatedRefreshToken> {
    const current = await this.findUsableToken(rawToken);
    const next = this.generateToken();
    const nextTokenHash = this.hashToken(next.token);
    const rotatedAt = new Date();
    const rotated = await this.refreshTokenRepository.markAsRotated(
      current.id,
      nextTokenHash,
      rotatedAt,
    );
    if (!rotated) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        AUTH_ERROR_MESSAGES.INVALID_REFRESH_TOKEN,
      );
    }
    await this.refreshTokenRepository.create({
      userId: current.userId,
      tokenHash: nextTokenHash,
      expiresAt: next.expiresAt,
    });
    return {
      userId: current.userId,
      token: next.token,
      expiresAt: next.expiresAt,
    };
  }

  async resolveTokenOwnerId(rawToken: string): Promise<string | null> {
    const record = await this.refreshTokenRepository.findByTokenHash(
      this.hashToken(rawToken),
    );
    return record?.userId ?? null;
  }

  async revokeAllRefreshTokens(userId: string): Promise<void> {
    await this.refreshTokenRepository.revokeAllForUser(userId, new Date());
  }

  private async findUsableToken(rawToken: string): Promise<RefreshTokenModel> {
    const record = await this.refreshTokenRepository.findByTokenHash(
      this.hashToken(rawToken),
    );
    if (
      !record ||
      record.revokedAt ||
      record.expiresAt.getTime() <= Date.now()
    ) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        AUTH_ERROR_MESSAGES.INVALID_REFRESH_TOKEN,
      );
    }
    return record;
  }

  private generateToken(): IssuedRefreshToken {
    const token = randomBytes(AUTH_CONFIG.REFRESH_TOKEN_BYTES).toString('hex');
    const expiresAt = new Date(Date.now() + AUTH_CONFIG.REFRESH_TOKEN_TTL_MS);
    return { token, expiresAt };
  }

  private hashToken(rawToken: string): string {
    return createHash(AUTH_CONFIG.REFRESH_TOKEN_HASH_ALGORITHM)
      .update(rawToken)
      .digest('hex');
  }
}
