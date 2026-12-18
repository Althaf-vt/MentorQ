import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  PLATFORM_SETTINGS_CONFIG,
  PLATFORM_SETTINGS_VALIDATION_MESSAGES,
} from '../constants/platform-settings.constants.js';

export class UpdateSettingsDto {
  @IsOptional()
  @IsBoolean()
  allowStudentRegistration?: boolean;

  @IsOptional()
  @IsBoolean()
  allowMentorRegistration?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(PLATFORM_SETTINGS_CONFIG.PLATFORM_NAME_MIN_LENGTH, {
    message: PLATFORM_SETTINGS_VALIDATION_MESSAGES.PLATFORM_NAME_TOO_SHORT,
  })
  @MaxLength(PLATFORM_SETTINGS_CONFIG.PLATFORM_NAME_MAX_LENGTH, {
    message: PLATFORM_SETTINGS_VALIDATION_MESSAGES.PLATFORM_NAME_TOO_LONG,
  })
  platformName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(PLATFORM_SETTINGS_CONFIG.PLATFORM_DESCRIPTION_MAX_LENGTH, {
    message: PLATFORM_SETTINGS_VALIDATION_MESSAGES.PLATFORM_DESCRIPTION_TOO_LONG,
  })
  platformDescription?: string;

  @IsOptional()
  @IsString()
  @MaxLength(PLATFORM_SETTINGS_CONFIG.LOGO_URL_MAX_LENGTH, {
    message: PLATFORM_SETTINGS_VALIDATION_MESSAGES.LOGO_URL_TOO_LONG,
  })
  @Matches(PLATFORM_SETTINGS_CONFIG.LOGO_URL_PATTERN, {
    message: PLATFORM_SETTINGS_VALIDATION_MESSAGES.LOGO_URL_INVALID,
  })
  logoUrl?: string;
}
