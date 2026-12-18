import { Injectable, Inject } from '@nestjs/common';
import { AppException, ErrorCode } from '../../../common/exceptions/app.exception.js';
import {
  PlatformBrandingResponseDto,
  PlatformRegistrationAvailability,
  PlatformSettingsModel,
  PlatformSettingsResponseDto,
} from '../types/platform-settings.type.js';
import { UpdateSettingsDto } from '../dto/settings.dto.js';
import { PLATFORM_SETTINGS_ERROR_MESSAGES } from '../constants/platform-settings.constants.js';
import {
  PLATFORM_SETTINGS_REPOSITORY,
  type IPlatformSettingsRepository,
} from '../repositories/platform-settings.repository.interface.js';
import { PlatformSettingsDtoMapper } from '../mappers/platform-settings.dto-mapper.js';

@Injectable()
export class SettingsService {
  constructor(
    @Inject(PLATFORM_SETTINGS_REPOSITORY)
    private readonly settingsRepository: IPlatformSettingsRepository,
  ) {}

  async getSettings(): Promise<PlatformSettingsResponseDto> {
    const settings = await this.requireSettings();
    return PlatformSettingsDtoMapper.toResponseDto(settings);
  }

  async getRegistrationAvailability(): Promise<PlatformRegistrationAvailability> {
    const settings = await this.settingsRepository.findSettings();
    if (!settings) {
      return PlatformSettingsDtoMapper.toDisabledRegistrationAvailability();
    }
    return PlatformSettingsDtoMapper.toRegistrationAvailability(settings);
  }

  async getBranding(): Promise<PlatformBrandingResponseDto> {
    const settings = await this.requireSettings();
    return PlatformSettingsDtoMapper.toBrandingResponseDto(settings);
  }

  async updateSettings(updateDto: UpdateSettingsDto): Promise<PlatformSettingsResponseDto> {
    const hasRegistrationChanges =
      updateDto.allowStudentRegistration !== undefined ||
      updateDto.allowMentorRegistration !== undefined;
    if (hasRegistrationChanges) {
      await this.settingsRepository.updateRegistrationToggles({
        allowStudentRegistration: updateDto.allowStudentRegistration,
        allowMentorRegistration: updateDto.allowMentorRegistration,
      });
    }

    const hasBrandingChanges =
      updateDto.platformName !== undefined ||
      updateDto.platformDescription !== undefined ||
      updateDto.logoUrl !== undefined;
    if (hasBrandingChanges) {
      await this.settingsRepository.updatePlatformBranding({
        platformName: updateDto.platformName,
        platformDescription: updateDto.platformDescription,
        logoUrl: updateDto.logoUrl,
      });
    }

    const settings = await this.requireSettings();
    return PlatformSettingsDtoMapper.toResponseDto(settings);
  }

  private async requireSettings(): Promise<PlatformSettingsModel> {
    const settings = await this.settingsRepository.findSettings();
    if (!settings) {
      throw new AppException(
        ErrorCode.SETTINGS_NOT_FOUND,
        PLATFORM_SETTINGS_ERROR_MESSAGES.SETTINGS_NOT_FOUND,
      );
    }
    return settings;
  }
}
