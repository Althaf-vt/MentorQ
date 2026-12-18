import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PlatformSettings, PlatformSettingsDocument } from '../schemas/settings.schema.js';
import { IPlatformSettingsRepository } from './platform-settings.repository.interface.js';
import {
  PlatformSettingsModel,
  UpdatePlatformBrandingInput,
  UpdateRegistrationTogglesInput,
} from '../types/platform-settings.type.js';
import { PlatformSettingsSchemaMapper } from './mappers/platform-settings.schema-mapper.js';

@Injectable()
export class PlatformSettingsRepository implements IPlatformSettingsRepository {
  constructor(
    @InjectModel(PlatformSettings.name)
    private readonly settingsModel: Model<PlatformSettingsDocument>,
  ) {}

  async findSettings(): Promise<PlatformSettingsModel | null> {
    const doc = await this.settingsModel.findOne().exec();
    return PlatformSettingsSchemaMapper.toDomainOrNull(doc);
  }

  async updateRegistrationToggles(
    toggles: UpdateRegistrationTogglesInput,
  ): Promise<PlatformSettingsModel | null> {
    const changes: UpdateRegistrationTogglesInput = {};
    if (toggles.allowStudentRegistration !== undefined) {
      changes.allowStudentRegistration = toggles.allowStudentRegistration;
    }
    if (toggles.allowMentorRegistration !== undefined) {
      changes.allowMentorRegistration = toggles.allowMentorRegistration;
    }

    const doc = await this.settingsModel
      .findOneAndUpdate({}, { $set: changes }, { returnDocument: 'after' })
      .exec();
    return PlatformSettingsSchemaMapper.toDomainOrNull(doc);
  }

  async updatePlatformBranding(
    branding: UpdatePlatformBrandingInput,
  ): Promise<PlatformSettingsModel | null> {
    const changes: UpdatePlatformBrandingInput = {};
    if (branding.platformName !== undefined) {
      changes.platformName = branding.platformName;
    }
    if (branding.platformDescription !== undefined) {
      changes.platformDescription = branding.platformDescription;
    }
    if (branding.logoUrl !== undefined) {
      changes.logoUrl = branding.logoUrl;
    }

    const doc = await this.settingsModel
      .findOneAndUpdate({}, { $set: changes }, { returnDocument: 'after' })
      .exec();
    return PlatformSettingsSchemaMapper.toDomainOrNull(doc);
  }

  async createDefaultSettings(): Promise<PlatformSettingsModel> {
    const defaultSettings = new this.settingsModel({});
    const saved = await defaultSettings.save();
    return PlatformSettingsSchemaMapper.toDomain(saved);
  }
}
