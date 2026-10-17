import { describe, expect, it } from 'vitest'
import { upstreamFailure } from '../../app/utils/upstream-failure'

/** A fetch error as useFetch and useAsyncData hold it: the route's own error body is `data`. */
const failed = (statusCode: number, data?: Record<string, unknown>) => ({ statusCode, data: { statusCode, data } })

describe('upstreamFailure', () => {
  it('reads the status, and a rate limit\'s wait in seconds', () => {
    expect(upstreamFailure(failed(429, { retry_after: '17' }))).toEqual({ status: 429, retryAfter: 17 })
    expect(upstreamFailure(failed(503))).toEqual({ status: 503, retryAfter: null })
  })

  it('ignores a wait that is not a positive whole number', () => {
    for (const retryAfter of ['0', '-3', '1.5', 'soon', '', '1e2', '0x11', '+5', ' 17 ']) {
      expect(upstreamFailure(failed(429, { retry_after: retryAfter }))?.retryAfter, retryAfter).toBeNull()
    }
  })

  it('is null when there is no failure to read', () => {
    expect(upstreamFailure(null)).toBeNull()
    expect(upstreamFailure(undefined)).toBeNull()
    expect(upstreamFailure({ message: 'no status' })).toBeNull()
  })
})
