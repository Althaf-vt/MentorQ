import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import {
  ADMIN_REPOSITORY,
  type IAdminRepository,
} from '../repositories/admin.repository.interface.js';
import { AdminStatus } from '../types/admin.type.js';
import {
  TOKEN_ACTORS,
  USER_ROLES,
} from '../../../common/constants/roles.constants.js';
import type { TokenPayload } from '../../../common/types/jwt-payload.type.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-request.type.js';

@Injectable()
export class AdminJwtStrategy extends PassportStrategy(Strategy, 'admin-jwt') {
  constructor(
    configService: ConfigService,
    @Inject(ADMIN_REPOSITORY) private readonly admins: IAdminRepository,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: TokenPayload): Promise<AuthenticatedUser> {
    if (payload.actor !== TOKEN_ACTORS.ADMIN) {
      throw new UnauthorizedException();
    }

    const admin = await this.admins.findById(payload.sub);
    if (!admin || admin.status !== AdminStatus.ACTIVE) {
      throw new UnauthorizedException();
    }

    return {
      id: admin.id,
      email: admin.email,
      role: USER_ROLES.ADMIN,
      actor: TOKEN_ACTORS.ADMIN,
    };
  }
}
