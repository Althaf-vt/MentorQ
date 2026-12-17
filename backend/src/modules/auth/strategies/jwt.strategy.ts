import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtTokenPayload } from '../types/auth.type.js';
import { AuthenticatedUser } from '../../../common/types/authenticated-request.type.js';
import {
  TOKEN_ACTORS,
  isUserRoleType,
} from '../../../common/constants/roles.constants.js';
import { UsersService } from '../../users/services/users.service.js';
import { AccountStatusPolicy } from '../policies/account-status.policy.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtTokenPayload): Promise<AuthenticatedUser> {
    if (payload.actor !== undefined && payload.actor !== TOKEN_ACTORS.USER) {
      throw new UnauthorizedException();
    }

    const user = await this.usersService.findByIdOrNull(payload.sub);
    if (!user || !isUserRoleType(user.role)) {
      throw new UnauthorizedException();
    }

    AccountStatusPolicy.assertActive(user.status);

    return { id: user.id, email: user.email, role: user.role };
  }
}
