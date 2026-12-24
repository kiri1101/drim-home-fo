import { describe, expect, it } from 'vitest'
import { safeReturnPath } from '../../shared/utils/return-path'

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
