/** A failed call to our own /api routes, as a page needs it: the status, and for a 429 how long to wait. */
export interface UpstreamFailure {
  status: number
  /** Seconds, from Laravel's Retry-After; null when it named none. */
  retryAfter: number | null
}

/**
 * Reads the error that useFetch and useAsyncData hold. The route's own error
 * body (h3's `{ statusCode, data }`) is the fetch error's `data`, so Laravel's
 * fields sit at `error.data.data`.
 */
export function upstreamFailure(error: unknown): UpstreamFailure | null {
  if (typeof error !== 'object' || error === null) {
    return null
  }
  const { statusCode, data } = error as { statusCode?: unknown, data?: { data?: { retry_after?: unknown } } | null }
  if (typeof statusCode !== 'number') {
    return null
  }
  const raw = data?.data?.retry_after
  const seconds = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : Number.NaN
  return { status: statusCode, retryAfter: Number.isInteger(seconds) && seconds > 0 ? seconds : null }
}
