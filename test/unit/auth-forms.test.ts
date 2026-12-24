import { describe, expect, it } from 'vitest'
import { pickFields, refusedOnlyFor } from '../../server/utils/auth-forms'
import { upstreamError } from '../../server/utils/upstream'

describe('pickFields', () => {
  it('keeps the listed fields that were sent, and nothing else', () => {
    expect(pickFields({ email: 'a@example.test', phone: null, is_admin: true }, ['email', 'phone', 'password'])).toEqual({ email: 'a@example.test', phone: null })
  })

  it.each([null, undefined, 'email=a', 7, ['email']])('takes nothing from a body that is not an object: %j', (body) => {
    expect(pickFields(body, ['email', 'length', '0'])).toEqual({})
  })
})

describe('refusedOnlyFor', () => {
  const refused = (status: number, errors: Record<string, string[]>) => upstreamError({ kind: 'response', status, body: { errors }, retryAfter: null })

  it('is true when that field is the only one refused', () => {
    expect(refusedOnlyFor(refused(422, { referral_code: ['Inconnu.'] }), 'referral_code')).toBe(true)
  })

  it('is false when another field is refused too, when none is, or for any other failure', () => {
    expect(refusedOnlyFor(refused(422, { referral_code: ['Inconnu.'], email: ['Pris.'] }), 'referral_code')).toBe(false)
    expect(refusedOnlyFor(refused(422, { email: ['Pris.'] }), 'referral_code')).toBe(false)
    expect(refusedOnlyFor(refused(422, {}), 'referral_code')).toBe(false)
    expect(refusedOnlyFor(refused(403, { referral_code: ['Inconnu.'] }), 'referral_code')).toBe(false)
    expect(refusedOnlyFor(new Error('offline'), 'referral_code')).toBe(false)
  })
})
