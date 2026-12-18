const DEFAULT_API_BASE_URL = 'http://localhost:3133/api/v1'

export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string) || DEFAULT_API_BASE_URL
