import { UserDocument } from '../../schemas/user.schema.js';
import { UserModel } from '../../types/user.type.js';
import { extractIdString, type PopulatedOrId } from '../../../../common/types/mongoose-populated.type.js';

export class UserSchemaMapper {
  static toDomain(doc: UserDocument): UserModel {
    const favoriteMentors = this.mapFavoriteMentors(doc.favorite_mentors ?? []);

    return {
      id: doc._id.toString(),
      _id: doc._id.toString(),
      fullName: doc.full_name,
      full_name: doc.full_name,
      email: doc.email,
      passwordHash: doc.password_hash,
      password_hash: doc.password_hash,
      role: doc.role,
      status: doc.status,
      isVerified: doc.is_verified,
      is_verified: doc.is_verified,
      avatarUrl: doc.avatar_url,
      bio: doc.bio,
      socialLinks: doc.social_links,
      isOnline: doc.is_online ?? false,
      favoriteMentors,
      tokenVersion: doc.token_version ?? 0,
      createdAt: doc.created_at,
      updatedAt: doc.updated_at,
    };
  }

  static toDomainList(docs: UserDocument[]): UserModel[] {
    return docs.map((doc) => this.toDomain(doc));
  }

  private static mapFavoriteMentors(entries: unknown[]): (string | UserModel)[] {
    return entries.map((entry) => {
      if (this.isPopulatedUser(entry)) {
        return this.toDomain(entry);
      }
      return extractIdString(entry as PopulatedOrId);
    });
  }

  private static isPopulatedUser(entry: unknown): entry is UserDocument {
    if (typeof entry !== 'object' || entry === null) return false;
    const candidate = entry as { email?: unknown; full_name?: unknown };
    return (
      typeof candidate.email === 'string' &&
      typeof candidate.full_name === 'string'
    );
  }
}
