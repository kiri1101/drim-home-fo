import { describe, expect, it } from 'vitest'
import { fieldErrors, formFailure, gateCopy } from '../../app/utils/account-errors'

const failed = (statusCode: number, data?: Record<string, unknown>) => ({ statusCode, data: { statusCode, data } })
const UNAVAILABLE = { kind: 'unavailable', message: 'Le service est momentanément indisponible. Réessayez dans un instant.' }
const UNKNOWN = { kind: 'unknown', message: 'Une erreur est survenue. Réessayez dans un instant.' }

describe('fieldErrors', () => {
  it('keeps the first message of each field', () => {
    const error = failed(422, { errors: { email: ['Déjà utilisée.', 'Trop longue.'], password: ['Trop court.'] } })

    expect(fieldErrors(error)).toEqual({ email: 'Déjà utilisée.', password: 'Trop court.' })
  })

  it('puts an error on one entry of a list under the list', () => {
    const error = failed(422, { errors: { 'zone_coverage.1': ['Quartier inconnu.'], 'zone_proposals.0': ['Nom trop long.'] } })

    expect(fieldErrors(error)).toEqual({ zone_coverage: 'Quartier inconnu.', zone_proposals: 'Nom trop long.' })
  })

  it.each([null, new Error('offline'), failed(503), failed(429, { errors: { email: ['Trop de tentatives.'] } })])('finds none in %j', (error) => {
    expect(fieldErrors(error)).toEqual({})
  })
})

describe('formFailure', () => {
  it('says what Laravel refused', () => {
    expect(formFailure(failed(422, { message: 'Résumé. (and 1 more error)', errors: { email: ['Déjà utilisée.'] } })))
      .toEqual({ kind: 'fields', message: 'Déjà utilisée.' })
  })

  it('says how long to wait', () => {
    expect(formFailure(failed(429, { message: 'Too Many Attempts.', retry_after: '45' })))
      .toEqual({ kind: 'rate-limited', message: 'Trop de tentatives. Réessayez dans 45 secondes.', retryAfter: 45 })
    expect(formFailure(failed(429, { retry_after: '1' })).message).toBe('Trop de tentatives. Réessayez dans 1 seconde.')
  })

  it('repeats the wait Laravel words itself after too many wrong passwords, which carries no Retry-After', () => {
    expect(formFailure(failed(429, { errors: { email: ['Trop de tentatives. Réessayez dans 812 secondes.'] } })))
      .toEqual({ kind: 'rate-limited', message: 'Trop de tentatives. Réessayez dans 812 secondes.' })
  })

  it('never shows the framework’s English when no wait is known', () => {
    expect(formFailure(failed(429, { message: 'Too Many Attempts.' })))
      .toEqual({ kind: 'rate-limited', message: 'Trop de tentatives. Réessayez dans un instant.' })
  })

  it.each([502, 503, 504])('says the service is down on a %i', (statusCode) => {
    expect(formFailure(failed(statusCode))).toEqual(UNAVAILABLE)
  })

  it('says the service is down when no answer came back at all', () => {
    expect(formFailure(new TypeError('Failed to fetch'))).toEqual(UNAVAILABLE)
  })

  it('explains a gate in our own words', () => {
    expect(formFailure(failed(403, { message: 'Your account has been suspended.', code: 'ACCOUNT_SUSPENDED' })))
      .toEqual({ kind: 'gate', message: gateCopy('ACCOUNT_SUSPENDED') })
  })

  it('says a used or expired reset link is no longer valid', () => {
    expect(formFailure(failed(422, { message: 'This password reset link is invalid.', code: 'INVALID_RESET_TOKEN' })))
      .toEqual({ kind: 'gate', message: 'Ce lien de réinitialisation n’est plus valide.' })
  })

  it.each([failed(403), failed(403, { code: 'SOMETHING_NEW' }), failed(500), failed(422)])('stays general about %j', (error) => {
    expect(formFailure(error)).toEqual(UNKNOWN)
  })
})

describe('gateCopy', () => {
  it('has its own words for each gate', () => {
    expect(gateCopy('EMAIL_VERIFICATION_REQUIRED')).toBe('Confirmez votre adresse e-mail pour continuer.')
    expect(gateCopy('ACCOUNT_SUSPENDED')).toBe('Votre compte est suspendu. Contactez-nous si vous pensez qu’il s’agit d’une erreur.')
    expect(gateCopy('AGENT_NOT_APPROVED')).toBe('Votre compte agent est en attente de vérification.')
  })
})
