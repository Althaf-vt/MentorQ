import {
  PlatformBrandingResponseDto,
  PlatformRegistrationAvailability,
  PlatformSettingsModel,
  PlatformSettingsResponseDto,
} from '../types/platform-settings.type.js';

export class PlatformSettingsDtoMapper {
  static toResponseDto(model: PlatformSettingsModel): PlatformSettingsResponseDto {
    return {
      allowStudentRegistration: model.allowStudentRegistration,
      allowMentorRegistration: model.allowMentorRegistration,
      platformName: model.platformName,
      platformDescription: model.platformDescription,
      logoUrl: model.logoUrl,
    };
  }

  static toRegistrationAvailability(
    model: PlatformSettingsModel,
  ): PlatformRegistrationAvailability {
    return {
      allowStudentRegistration: model.allowStudentRegistration,
      allowMentorRegistration: model.allowMentorRegistration,
    };
  }

  static toDisabledRegistrationAvailability(): PlatformRegistrationAvailability {
    return {
      allowStudentRegistration: false,
      allowMentorRegistration: false,
    };
  }

  static toBrandingResponseDto(model: PlatformSettingsModel): PlatformBrandingResponseDto {
    return {
      platformName: model.platformName,
      platformDescription: model.platformDescription,
      logoUrl: model.logoUrl,
    };
  }
}
