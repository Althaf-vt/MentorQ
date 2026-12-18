import * as bcrypt from 'bcrypt';
import { AUTH_CONFIG } from '../constants/auth.constants.js';

export class PasswordPolicy {
  static hash(password: string): Promise<string> {
    return bcrypt.hash(password, AUTH_CONFIG.BCRYPT_SALT_ROUNDS);
  }

  static verify(password: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(password, passwordHash);
  }
}
