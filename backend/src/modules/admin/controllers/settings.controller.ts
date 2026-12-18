import { Controller, Get, Patch, Body, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import { USER_ROLES } from '../../../common/constants/roles.constants.js';
import { SettingsService } from '../../platform-settings/services/settings.service.js';
import { UpdateSettingsDto } from '../../platform-settings/dto/settings.dto.js';
import { PlatformSettingsResponseDto } from '../../platform-settings/types/platform-settings.type.js';

@Controller('api/v1/admin/settings')
@UseGuards(AuthGuard('admin-jwt'), RolesGuard)
@Roles(USER_ROLES.ADMIN)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  async getSettings(): Promise<PlatformSettingsResponseDto> {
    return this.settingsService.getSettings();
  }

  @Patch()
  async updateSettings(
    @Body() updateDto: UpdateSettingsDto,
  ): Promise<PlatformSettingsResponseDto> {
    return this.settingsService.updateSettings(updateDto);
  }
}
