import { describe, expect, it } from 'vitest'
import { csrfVerdict, type CsrfInput, type CsrfVerdict } from '../../server/utils/csrf'

const SITE = 'https://drymhome.test'
const signIn: CsrfInput = { method: 'POST', path: '/api/auth/login', origin: SITE, contentType: 'application/json', siteOrigin: SITE }

const CASES: [what: string, change: Partial<CsrfInput>, verdict: CsrfVerdict][] = [
  ['a same-origin JSON POST', {}, 'allow'],
  ['JSON with a charset', { contentType: 'application/json; charset=utf-8' }, 'allow'],
  ['JSON written in capitals', { contentType: 'Application/JSON' }, 'allow'],
  ['another site', { origin: 'https://evil.example' }, 'cross-origin'],
  ['a site whose name starts with ours', { origin: `${SITE}.evil.example` }, 'cross-origin'],
  ['a subdomain of ours', { origin: 'https://blog.drymhome.test' }, 'cross-origin'],
  ['our name over plain HTTP', { origin: 'http://drymhome.test' }, 'cross-origin'],
  ['the null origin of a sandboxed frame', { origin: 'null' }, 'cross-origin'],
  ['another site that claims same-origin', { origin: 'https://evil.example', secFetchSite: 'same-origin' }, 'cross-origin'],
  ['no Origin, from another site', { origin: undefined, secFetchSite: 'cross-site' }, 'cross-origin'],
  ['no Origin, from a sibling subdomain', { origin: undefined, secFetchSite: 'same-site' }, 'cross-origin'],
  ['no Origin, from this site', { origin: undefined, secFetchSite: 'same-origin' }, 'allow'],
  ['no Origin, started by the visitor', { origin: undefined, secFetchSite: 'none' }, 'allow'],
  ['a client that is not a browser', { origin: undefined }, 'allow'],
  ['a plain form', { contentType: 'application/x-www-form-urlencoded' }, 'not-json'],
  ['a file form', { contentType: 'multipart/form-data; boundary=x' }, 'not-json'],
  ['JSON disguised as text', { contentType: 'text/plain' }, 'not-json'],
  ['JSON named only in a parameter', { contentType: 'text/plain; application/json' }, 'not-json'],
  ['a type that starts like JSON', { contentType: 'application/json-patch+json' }, 'not-json'],
  ['no content type', { contentType: undefined }, 'not-json'],
  ['a PATCH form', { method: 'PATCH', contentType: 'text/plain' }, 'not-json'],
  ['a PUT form', { method: 'PUT', contentType: 'text/plain' }, 'not-json'],
  ['a DELETE without a body', { method: 'DELETE', contentType: undefined }, 'allow'],
  ['a DELETE from another site', { method: 'DELETE', origin: 'https://evil.example', contentType: undefined }, 'cross-origin'],
  ['a form whose method is in small letters', { method: 'patch', contentType: 'text/plain' }, 'not-json'],
  ['a read from anywhere', { method: 'GET', path: '/api/listings', origin: 'https://evil.example', contentType: undefined }, 'allow'],
  ['a HEAD from anywhere', { method: 'HEAD', path: '/api/listings', origin: 'https://evil.example', contentType: undefined }, 'allow'],
  ['a POST outside /api/', { path: '/connexion', origin: 'https://evil.example' }, 'allow'],
]

describe('csrfVerdict', () => {
  it.each(CASES)('%s', (_what, change, verdict) => {
    expect(csrfVerdict({ ...signIn, ...change })).toBe(verdict)
  })
})
