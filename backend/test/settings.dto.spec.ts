import { describe, it, expect } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateSettingsDto } from '../src/modules/platform-settings/dto/settings.dto.js';
import { PLATFORM_SETTINGS_CONFIG } from '../src/modules/platform-settings/constants/platform-settings.constants.js';

function makeDto(overrides: Partial<UpdateSettingsDto> = {}): UpdateSettingsDto {
  return plainToInstance(UpdateSettingsDto, overrides);
}

describe('UpdateSettingsDto', () => {
  it('accepts relative and absolute logo URLs', async () => {
    await expect(validate(makeDto({ logoUrl: '/logo.png' }))).resolves.toHaveLength(0);
    await expect(
      validate(makeDto({ logoUrl: 'https://cdn.example.com/logo.svg' })),
    ).resolves.toHaveLength(0);
    await expect(
      validate(makeDto({ logoUrl: 'http://localhost:3133/logo.png' })),
    ).resolves.toHaveLength(0);
  });

  it('rejects protocol-relative, javascript, and pathless logo URLs', async () => {
    const invalidUrls = [
      '//evil.example/logo.png',
      'javascript:alert(1)',
      'logo.png',
      '/',
    ];

    for (const logoUrl of invalidUrls) {
      const errors = await validate(makeDto({ logoUrl }));
      expect(errors.some((error) => error.property === 'logoUrl')).toBe(true);
    }
  });

  it('rejects platform names and descriptions over configured limits', async () => {
    const longName = await validate(
      makeDto({
        platformName: 'x'.repeat(
          PLATFORM_SETTINGS_CONFIG.PLATFORM_NAME_MAX_LENGTH + 1,
        ),
      }),
    );
    expect(longName.some((error) => error.property === 'platformName')).toBe(true);

    const longDescription = await validate(
      makeDto({
        platformDescription: 'x'.repeat(
          PLATFORM_SETTINGS_CONFIG.PLATFORM_DESCRIPTION_MAX_LENGTH + 1,
        ),
      }),
    );
    expect(
      longDescription.some((error) => error.property === 'platformDescription'),
    ).toBe(true);
  });
});
