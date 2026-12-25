import { describe, expect, it } from 'vitest'
import { pageToComeBackTo, safeReturnPath, withReturnPath } from '../../shared/utils/return-path'

describe('safeReturnPath', () => {
  it.each(['/', '/compte', '/compte#x', '/annonce/abc?x=1', '/recherche?retour=//evil.example', '/annonce/a//b'])('keeps %s', (path) => {
    expect(safeReturnPath(path)).toBe(path)
  })

  it.each([
    '//evil.example',
    '/\\evil.example',
    '\\\\evil.example',
    'https://evil.example',
    '/%2F%2Fevil.example',
    '/%5Cevil.example',
    '/.//evil.example',
    '/x/..//evil.example',
    '/%2e//evil.example',
    'javascript:alert(1)',
    ' /compte',
    '/\t/evil.example',
    '/compte\n',
    '/compte\u0000',
    'compte',
    '',
    undefined,
    null,
    7,
    ['/compte'],
  ])('falls back to the home page for %j', (value) => {
    expect(safeReturnPath(value)).toBe('/')
  })
})

describe('withReturnPath', () => {
  it('carries the page to come back to, its own query included', () => {
    expect(withReturnPath('/connexion', '/recherche?type=sale&page=2')).toEqual({ path: '/connexion', query: { retour: '/recherche?type=sale&page=2' } })
  })

  it.each(['/', '//evil.example', undefined])('adds nothing for %j', (from) => {
    expect(withReturnPath('/connexion', from)).toEqual({ path: '/connexion' })
  })
})

describe('pageToComeBackTo', () => {
  it('is the page itself, its query included', () => {
    expect(pageToComeBackTo({ path: '/recherche', fullPath: '/recherche?type=sale', query: { type: 'sale' } })).toBe('/recherche?type=sale')
  })

  it.each(['/connexion', '/inscription', '/mot-de-passe-oublie', '/nouveau-mot-de-passe', '/nouveau-mot-de-passe/', '/email-confirme', '/email-modifie'])('is never %s, whose link may hold a secret', (path) => {
    expect(pageToComeBackTo({ path, fullPath: `${path}?token=secret`, query: { token: 'secret' } })).toBeUndefined()
    expect(pageToComeBackTo({ path, fullPath: `${path}?retour=/annonce/abc`, query: { retour: '/annonce/abc' } })).toBe('/annonce/abc')
  })
})
