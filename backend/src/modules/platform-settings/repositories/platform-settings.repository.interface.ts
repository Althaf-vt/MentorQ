import {
  PlatformSettingsModel,
  UpdatePlatformBrandingInput,
  UpdateRegistrationTogglesInput,
} from '../types/platform-settings.type.js';

export const PLATFORM_SETTINGS_REPOSITORY = Symbol('PLATFORM_SETTINGS_REPOSITORY');

export interface IPlatformSettingsRepository {
  findSettings(): Promise<PlatformSettingsModel | null>;
  updateRegistrationToggles(
    toggles: UpdateRegistrationTogglesInput,
  ): Promise<PlatformSettingsModel | null>;
  updatePlatformBranding(
    branding: UpdatePlatformBrandingInput,
  ): Promise<PlatformSettingsModel | null>;
  createDefaultSettings(): Promise<PlatformSettingsModel>;
}
