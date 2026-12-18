import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import type { BaseQueryFn, FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query'
import { getToken, getActiveRole, roleFromUser } from '@/lib/roleContext'
import { logout, tokenRefreshed } from '@/store/slices/authSlice'
import type { AuthResponse, ReauthExtraOptions } from '@/types/auth.types'

const baseUrl = (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:3133/api/v1'

// ---------------------------------------------------------------------------
// Raw base query — attaches the role-namespaced Bearer token and sends the
// httpOnly refresh cookie on every request.
// ---------------------------------------------------------------------------
const rawBaseQuery = fetchBaseQuery({
  baseUrl,
  credentials: 'include',
  prepareHeaders: (headers) => {
    const token = getToken() // auto-resolves role from current URL
    if (token) {
      headers.set('authorization', `Bearer ${token}`)
    }
    return headers
  },
})

// Refresh authenticates solely with the httpOnly cookie, so it must never
// carry the expired Bearer token.
const refreshBaseQuery = fetchBaseQuery({
  baseUrl,
  credentials: 'include',
})

// Coalesce concurrent 401s into a single refresh call: the backend rotates the
// refresh token on every call, so parallel refreshes would invalidate each other.
let inFlightRefresh: Promise<AuthResponse | null> | null = null

const requestRefresh = (
  api: Parameters<typeof refreshBaseQuery>[1],
  extraOptions: ReauthExtraOptions,
): Promise<AuthResponse | null> => {
  if (inFlightRefresh) {
    return inFlightRefresh
  }

  const request = Promise.resolve(
    refreshBaseQuery(
      { url: '/auth/refresh', method: 'POST' },
      api,
      extraOptions,
    ),
  )
    .then((refreshResult) => (refreshResult.data as AuthResponse | undefined) ?? null)
    .finally(() => {
      inFlightRefresh = null
    })

  inFlightRefresh = request
  return request
}

// ---------------------------------------------------------------------------
// Wrapper with automatic 401 → refresh → single retry logic
// ---------------------------------------------------------------------------
const baseQueryWithReauth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError,
  ReauthExtraOptions
> = async (args, api, extraOptions) => {
  const result = await rawBaseQuery(args, api, extraOptions)

  if (result.error?.status !== 401 || extraOptions?._retry) {
    return result
  }

  const role = getActiveRole()
  if (role === 'admin') {
    // Admin tokens use a dedicated strategy and have no refresh endpoint.
    api.dispatch(logout(role))
    return result
  }

  const refreshed = await requestRefresh(api, extraOptions)

  if (!refreshed) {
    api.dispatch(logout(role))
    return result
  }

  if (roleFromUser(refreshed.user) !== role) {
    // The refresh cookie belongs to another role's session; do not mix tokens.
    api.dispatch(logout(role))
    return result
  }

  api.dispatch(tokenRefreshed({ role, token: refreshed.access_token }))

  return rawBaseQuery(args, api, { ...extraOptions, _retry: true })
}

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: ['User', 'Mentor', 'Ticket', 'Queue', 'Notification', 'Review', 'Directory', 'FavoriteMentors', 'Settings', 'Session'],
  endpoints: () => ({}),
})
