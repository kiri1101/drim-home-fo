import { describe, expect, it } from 'vitest'
import { isUpstreamFailure, upstreamError, upstreamLogLine, type UpstreamOutcome } from '../../server/utils/upstream'

const answered = (status: number, body: unknown = {}, retryAfter: string | null = null): UpstreamOutcome =>
  ({ kind: 'response', status, body, retryAfter })

describe('upstreamError', () => {
  it('turns any Laravel 5xx into 502, and passes none of its body on', () => {
    for (const outcome of [answered(500, { message: 'Server Error' }), answered(503), answered(500, '<html><body>Whoops</body></html>')]) {
      const error = upstreamError(outcome)
      expect(error.statusCode).toBe(502)
      expect(error.data).toBeUndefined()
    }
  })

  it('answers 503 when Laravel cannot be reached, and 504 when it is too slow', () => {
    expect(upstreamError({ kind: 'unreachable' }).statusCode).toBe(503)
    expect(upstreamError({ kind: 'timeout' }).statusCode).toBe(504)
  })

  it('passes a 4xx through with Laravel\'s own fields, and nothing else', () => {
    const error = upstreamError(answered(422, {
      message: 'Invalid', code: 'listing.bad', errors: { price: ['Too low.'] }, meta: { limit: 3 }, trace: ['/var/www/app.php'],
    }))
    expect(error.statusCode).toBe(422)
    expect(error.data).toEqual({ message: 'Invalid', code: 'listing.bad', errors: { price: ['Too low.'] }, meta: { limit: 3 } })
  })

  it('passes a 4xx whose body is not JSON through with no fields', () => {
    const error = upstreamError(answered(404, 'Not Found'))
    expect(error.statusCode).toBe(404)
    expect(error.data).toEqual({})
  })

  it('keeps a rate limit\'s Retry-After, and invents none', () => {
    expect(upstreamError(answered(429, { message: 'Too Many Attempts.' }, '17')).data)
      .toEqual({ message: 'Too Many Attempts.', retry_after: '17' })
    expect(upstreamError(answered(429, { message: 'Too Many Attempts.' })).data)
      .toEqual({ message: 'Too Many Attempts.' })
  })
})

describe('upstreamLogLine', () => {
  it('names the method, the path without its query, the outcome and the time', () => {
    expect(upstreamLogLine('GET', '/listings?location_id=abc&max_price=1', answered(502), 123.4)).toBe('[laravel] GET /listings 502 123ms')
    expect(upstreamLogLine('GET', '/listings', { kind: 'timeout' }, 8000)).toBe('[laravel] GET /listings timeout 8000ms')
  })
})

describe('isUpstreamFailure', () => {
  it('counts Laravel failing, the link failing and throttling, not a visitor\'s 404 or 422', () => {
    const failures: UpstreamOutcome[] = [answered(500), answered(429), { kind: 'timeout' }, { kind: 'unreachable' }]
    expect(failures.every(isUpstreamFailure)).toBe(true)
    expect([answered(404), answered(422)].some(isUpstreamFailure)).toBe(false)
  })
})
