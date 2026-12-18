import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JwtTokenPayload } from '../types/auth.type.js';
import { AuthenticatedUser } from '../../../common/types/authenticated-request.type.js';
import { isUserRoleType } from '../../../common/constants/roles.constants.js';
import { UsersService } from '../../users/services/users.service.js';
import { AccountStatusPolicy } from '../policies/account-status.policy.js';
import { TokenValidityPolicy } from '../policies/token-validity.policy.js';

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
    if (!TokenValidityPolicy.isUserAccessToken(payload)) {
      throw new UnauthorizedException();
    }

    const user = await this.usersService.findByIdOrNull(payload.sub);
    if (!user || !isUserRoleType(user.role)) {
      throw new UnauthorizedException();
    }

    AccountStatusPolicy.assertActive(user.status);

    if (!TokenValidityPolicy.isVersionCurrent(payload.tokenVersion, user)) {
      throw new UnauthorizedException();
    }

    return { id: user.id, email: user.email, role: user.role };
  }
}
