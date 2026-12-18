import { baseApi } from './baseApi';
import type { PlatformBranding } from '@/types/settings.types';

export const settingsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getPlatformBranding: builder.query<PlatformBranding, void>({
      query: () => '/settings',
      providesTags: ['Settings'],
    }),
  }),
});

export const { useGetPlatformBrandingQuery } = settingsApi;
