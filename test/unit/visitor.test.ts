import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { deviceIdFrom, forwardedClientIp, inheritedVisitor, INTERNAL_VISITOR_KEY, normaliseIp, VISITOR_HEADER, VISITOR_KEY_HEADER } from '../../server/utils/visitor'

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('deviceIdFrom', () => {
  it('keeps a device id this server issued', () => {
    const id = randomUUID()
    expect(deviceIdFrom(id)).toEqual({ id, isNew: false })
  })

  it('issues a new one when the cookie is missing, tampered or not ours', () => {
    for (const cookie of [undefined, '', 'not-a-uuid', 'F47AC10B-58CC-4372-A567-0E02B2C3D479', '00000000-0000-1000-8000-000000000000', `${randomUUID()};x`]) {
      const device = deviceIdFrom(cookie)
      expect(device.isNew, String(cookie)).toBe(true)
      expect(device.id).toMatch(V4)
      expect(device.id).not.toBe(cookie)
    }
  })
})

describe('normaliseIp', () => {
  it('unwraps an IPv4 address from its IPv6 mapping, and leaves the rest alone', () => {
    expect(normaliseIp('::ffff:203.0.113.7')).toBe('203.0.113.7')
    expect(normaliseIp('2001:db8::1')).toBe('2001:db8::1')
    expect(normaliseIp(undefined)).toBe('')
  })
})

describe('forwardedClientIp', () => {
  it('takes the address our proxy appended, never one the visitor wrote before it', () => {
    // nginx's $proxy_add_x_forwarded_for keeps what the client sent and appends the real peer.
    expect(forwardedClientIp('203.0.113.9, 198.51.100.4')).toBe('198.51.100.4')
    expect(forwardedClientIp('198.51.100.4')).toBe('198.51.100.4')
    expect(forwardedClientIp(' 198.51.100.4 ')).toBe('198.51.100.4')
  })

  it('gives nothing when the header is missing or empty', () => {
    for (const header of [undefined, '', ' ', ', ']) {
      expect(forwardedClientIp(header), String(header)).toBeUndefined()
    }
  })
})

describe('inheritedVisitor', () => {
  const visitor = { ip: '203.0.113.7', deviceId: randomUUID(), userAgent: 'Mozilla/5.0', acceptLanguage: 'fr-CM' }
  const carrying = (key: string | undefined, body: string) => ({ [VISITOR_KEY_HEADER]: key, [VISITOR_HEADER]: body })

  it('believes the visitor an in-process call carries with this process\'s key', () => {
    expect(inheritedVisitor(carrying(INTERNAL_VISITOR_KEY, JSON.stringify(visitor)))).toEqual(visitor)
  })

  it('believes nothing without the key, with a wrong key, broken JSON or the wrong shape', () => {
    expect(inheritedVisitor(carrying(undefined, JSON.stringify(visitor)))).toBeNull()
    expect(inheritedVisitor(carrying(randomUUID(), JSON.stringify(visitor)))).toBeNull()
    expect(inheritedVisitor(carrying(INTERNAL_VISITOR_KEY, '{nope'))).toBeNull()
    expect(inheritedVisitor(carrying(INTERNAL_VISITOR_KEY, JSON.stringify({ ...visitor, deviceId: 'forged' })))).toBeNull()
    expect(inheritedVisitor({})).toBeNull()
  })
})
