import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './services/auth.service.js';
import { PasswordResetService } from './services/password-reset.service.js';
import { PasswordResetTokenService } from './services/password-reset-token.service.js';
import { AuthController } from './controllers/auth.controller.js';
import { UsersModule } from '../users/users.module.js';
import { Otp, OtpSchema } from './schemas/otp.schema.js';
import {
  RefreshToken,
  RefreshTokenSchema,
} from './schemas/refresh-token.schema.js';
import { OtpRepository } from './repositories/otp.repository.js';
import { OTP_REPOSITORY } from './repositories/otp.repository.interface.js';
import { RefreshTokenRepository } from './repositories/refresh-token.repository.js';
import { REFRESH_TOKEN_REPOSITORY } from './repositories/refresh-token.repository.interface.js';
import { MailService } from './services/mail.service.js';
import { RefreshTokenService } from './services/refresh-token.service.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { GoogleStrategy } from './strategies/google.strategy.js';
import { UserStatusListener } from './events/user-status.listener.js';
import { AUTH_CONFIG } from './constants/auth.constants.js';
import { PlatformSettingsModule } from '../platform-settings/platform-settings.module.js';

@Module({
  imports: [
    UsersModule,
    PlatformSettingsModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    MongooseModule.forFeature([
      { name: Otp.name, schema: OtpSchema },
      { name: RefreshToken.name, schema: RefreshTokenSchema },
    ]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: AUTH_CONFIG.ACCESS_TOKEN_TTL },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordResetService,
    PasswordResetTokenService,
    MailService,
    JwtStrategy,
    GoogleStrategy,
    UserStatusListener,
    {
      provide: OTP_REPOSITORY,
      useClass: OtpRepository,
    },
    {
      provide: REFRESH_TOKEN_REPOSITORY,
      useClass: RefreshTokenRepository,
    },
    RefreshTokenService,
  ],
  exports: [AuthService, PassportModule, MailService],
})
export class AuthModule {}
