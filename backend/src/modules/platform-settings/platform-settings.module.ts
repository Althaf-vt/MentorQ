import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PlatformSettings, PlatformSettingsSchema } from './schemas/settings.schema.js';
import { PlatformSettingsRepository } from './repositories/platform-settings.repository.js';
import { PLATFORM_SETTINGS_REPOSITORY } from './repositories/platform-settings.repository.interface.js';
import { PlatformSettingsController } from './controllers/platform-settings.controller.js';
import { SettingsSeederService } from './services/settings-seeder.service.js';
import { SettingsService } from './services/settings.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PlatformSettings.name, schema: PlatformSettingsSchema },
    ]),
  ],
  controllers: [PlatformSettingsController],
  providers: [
    {
      provide: PLATFORM_SETTINGS_REPOSITORY,
      useClass: PlatformSettingsRepository,
    },
    SettingsSeederService,
    SettingsService,
  ],
  exports: [SettingsService],
})
export class PlatformSettingsModule {}
