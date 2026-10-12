/**
 * Phase B only: the fixture routes answer a search or a listing the capture
 * never took with a 404 whose body carries `reason: 'fixture-not-captured'`.
 * Measured on both the server-rendered and the client path, the error's `data`
 * is that body, so the marker sits at `error.data.data.reason`. This is the one
 * place that shape is read; it goes when the pages talk to the real backend.
 */
export function isNotCaptured(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false
  }
  const { statusCode, data } = error as { statusCode?: unknown, data?: { data?: { reason?: unknown } } | null }
  return statusCode === 404 && data?.data?.reason === 'fixture-not-captured'
}
