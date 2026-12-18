import { Controller, Get } from '@nestjs/common';
import { SettingsService } from '../services/settings.service.js';
import { PlatformBrandingResponseDto } from '../types/platform-settings.type.js';

@Controller('api/v1/settings')
export class PlatformSettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  async getBranding(): Promise<PlatformBrandingResponseDto> {
    return this.settingsService.getBranding();
  }
}
