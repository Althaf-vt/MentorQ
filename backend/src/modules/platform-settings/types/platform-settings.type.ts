export interface PlatformSettingsModel {
  id: string;
  allowStudentRegistration: boolean;
  allowMentorRegistration: boolean;
  platformName: string;
  platformDescription: string;
  logoUrl: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface UpdateRegistrationTogglesInput {
  allowStudentRegistration?: boolean;
  allowMentorRegistration?: boolean;
}

export interface UpdatePlatformBrandingInput {
  platformName?: string;
  platformDescription?: string;
  logoUrl?: string;
}

export interface PlatformSettingsResponseDto {
  allowStudentRegistration: boolean;
  allowMentorRegistration: boolean;
  platformName: string;
  platformDescription: string;
  logoUrl: string;
}

export interface PlatformRegistrationAvailability {
  allowStudentRegistration: boolean;
  allowMentorRegistration: boolean;
}

export interface PlatformBrandingResponseDto {
  platformName: string;
  platformDescription: string;
  logoUrl: string;
}
