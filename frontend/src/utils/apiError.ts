interface ApiErrorPayload {
  data?: {
    message?: unknown
  }
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  const payload = (error as ApiErrorPayload | undefined)?.data?.message
  if (Array.isArray(payload)) {
    const messages = payload.filter(
      (entry): entry is string => typeof entry === 'string' && entry.trim().length > 0,
    )
    if (messages.length > 0) {
      return messages.join(' ')
    }
  }
  if (typeof payload === 'string' && payload.trim().length > 0) {
    return payload
  }
  return fallback
}
