import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SettingsService } from '../src/modules/platform-settings/services/settings.service.js';
import type { IPlatformSettingsRepository } from '../src/modules/platform-settings/repositories/platform-settings.repository.interface.js';
import type { PlatformSettingsModel } from '../src/modules/platform-settings/types/platform-settings.type.js';
import { ErrorCode } from '../src/common/exceptions/app.exception.js';

function makeSettings(
  overrides: Partial<PlatformSettingsModel> = {},
): PlatformSettingsModel {
  return {
    id: 'settings-1',
    allowStudentRegistration: true,
    allowMentorRegistration: true,
    platformName: 'MentorQ',
    platformDescription: 'Expert guidance for your journey',
    logoUrl: '/logo.png',
    ...overrides,
  };
}

describe('SettingsService', () => {
  const findSettingsMock = vi.fn();
  const updateRegistrationTogglesMock = vi.fn();
  const updatePlatformBrandingMock = vi.fn();
  let service: SettingsService;

  beforeEach(() => {
    vi.clearAllMocks();
    findSettingsMock.mockResolvedValue(makeSettings());
    const repository = {
      findSettings: findSettingsMock,
      updateRegistrationToggles: updateRegistrationTogglesMock,
      updatePlatformBranding: updatePlatformBrandingMock,
    } as unknown as IPlatformSettingsRepository;
    service = new SettingsService(repository);
  });

  it('returns registration availability from stored settings', async () => {
    findSettingsMock.mockResolvedValue(
      makeSettings({ allowStudentRegistration: false }),
    );

    await expect(service.getRegistrationAvailability()).resolves.toEqual({
      allowStudentRegistration: false,
      allowMentorRegistration: true,
    });
  });

  it('fails closed for registration when settings are missing', async () => {
    findSettingsMock.mockResolvedValue(null);

    await expect(service.getRegistrationAvailability()).resolves.toEqual({
      allowStudentRegistration: false,
      allowMentorRegistration: false,
    });
  });

  it('returns public branding fields', async () => {
    await expect(service.getBranding()).resolves.toEqual({
      platformName: 'MentorQ',
      platformDescription: 'Expert guidance for your journey',
      logoUrl: '/logo.png',
    });
  });

  it('throws SETTINGS_NOT_FOUND when branding settings are missing', async () => {
    findSettingsMock.mockResolvedValue(null);

    await expect(service.getBranding()).rejects.toMatchObject({
      code: ErrorCode.SETTINGS_NOT_FOUND,
    });
  });

  it('updates only provided registration toggles', async () => {
    findSettingsMock.mockResolvedValue(
      makeSettings({ allowStudentRegistration: false }),
    );

    const result = await service.updateSettings({
      allowStudentRegistration: false,
    });

    expect(updateRegistrationTogglesMock).toHaveBeenCalledWith({
      allowStudentRegistration: false,
      allowMentorRegistration: undefined,
    });
    expect(updatePlatformBrandingMock).not.toHaveBeenCalled();
    expect(result.allowStudentRegistration).toBe(false);
  });

  it('updates only provided branding fields', async () => {
    findSettingsMock.mockResolvedValue(makeSettings({ platformName: 'CampusQ' }));

    const result = await service.updateSettings({ platformName: 'CampusQ' });

    expect(updatePlatformBrandingMock).toHaveBeenCalledWith({
      platformName: 'CampusQ',
      platformDescription: undefined,
      logoUrl: undefined,
    });
    expect(updateRegistrationTogglesMock).not.toHaveBeenCalled();
    expect(result.platformName).toBe('CampusQ');
  });

  it('updates both groups when both are provided', async () => {
    await service.updateSettings({
      allowMentorRegistration: false,
      logoUrl: 'https://cdn.example.com/logo.svg',
    });

    expect(updateRegistrationTogglesMock).toHaveBeenCalledWith({
      allowStudentRegistration: undefined,
      allowMentorRegistration: false,
    });
    expect(updatePlatformBrandingMock).toHaveBeenCalledWith({
      platformName: undefined,
      platformDescription: undefined,
      logoUrl: 'https://cdn.example.com/logo.svg',
    });
  });

  it('throws SETTINGS_NOT_FOUND when updating without stored settings', async () => {
    findSettingsMock.mockResolvedValue(null);

    await expect(
      service.updateSettings({ platformName: 'CampusQ' }),
    ).rejects.toMatchObject({
      code: ErrorCode.SETTINGS_NOT_FOUND,
    });
  });
});
