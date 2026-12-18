import { RefreshTokenDocument } from '../../schemas/refresh-token.schema.js';
import { RefreshTokenModel } from '../../types/refresh-token.type.js';

export class RefreshTokenSchemaMapper {
  static toDomain(doc: RefreshTokenDocument): RefreshTokenModel {
    return {
      id: doc._id.toString(),
      userId: doc.user_id.toString(),
      tokenHash: doc.token_hash,
      expiresAt: doc.expires_at,
      revokedAt: doc.revoked_at,
      replacedByTokenHash: doc.replaced_by_token_hash,
      createdAt: doc.created_at,
      updatedAt: doc.updated_at,
    };
  }
}
