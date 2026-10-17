import { randomUUID } from 'node:crypto'

/** Who is asking, as Laravel must see it: never the Nuxt server itself (spec §1). */
export interface Visitor {
  ip: string
  deviceId: string
  userAgent: string
  acceptLanguage: string
}

/**
 * The device id cookie. HttpOnly, Secure, SameSite=Lax, a year long. The
 * `__Host-` prefix forces Secure and Path=/ and forbids a Domain, so no
 * sibling subdomain can plant or overwrite it. It grants nothing: at worst a
 * forged request spends its owner's rate-limit budget.
 */
export const DEVICE_COOKIE = '__Host-drym_did'
export const DEVICE_COOKIE_MAX_AGE = 31_536_000

/** The visitor, written into the request's own headers so in-process calls inherit it (server/middleware/visitor.ts). */
export const VISITOR_HEADER = 'x-drym-visitor'
export const VISITOR_KEY_HEADER = 'x-drym-visitor-key'

/** Known to this process alone, and new on every start: it proves an in-process call came from this server. */
export const INTERNAL_VISITOR_KEY = randomUUID()

const DEVICE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** The device id the cookie holds, or a new one when it is missing or not one this server issued (a lowercase UUID v4). */
export function deviceIdFrom(cookie: string | undefined): { id: string, isNew: boolean } {
  return cookie !== undefined && DEVICE_ID.test(cookie)
    ? { id: cookie, isNew: false }
    : { id: randomUUID(), isNew: true }
}

/** Node reports an IPv4 visitor on a dual-stack socket as `::ffff:203.0.113.7`; Laravel wants the plain address. */
export function normaliseIp(ip: string | undefined): string {
  return (ip ?? '').replace(/^::ffff:/, '')
}

/**
 * The visitor's address from `X-Forwarded-For`, behind the one reverse proxy we
 * run: the LAST entry, which that proxy appended from the socket it saw. Every
 * entry before it is whatever the visitor sent, so taking the first (as h3's
 * `getRequestIP` does) would let anyone choose their IP.
 */
export function forwardedClientIp(header: string | undefined): string | undefined {
  const last = header?.split(',').at(-1)?.trim()
  return last === '' ? undefined : last
}

/** The visitor an in-process call carries, believed only with this process's key; null for anything else. */
export function inheritedVisitor(headers: Record<string, string | string[] | undefined>): Visitor | null {
  const body = headers[VISITOR_HEADER]
  if (headers[VISITOR_KEY_HEADER] !== INTERNAL_VISITOR_KEY || typeof body !== 'string') {
    return null
  }
  try {
    const value: unknown = JSON.parse(body)
    return isVisitor(value) ? value : null
  } catch {
    return null
  }
}

function isVisitor(value: unknown): value is Visitor {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const { ip, deviceId, userAgent, acceptLanguage } = value as Record<string, unknown>
  return typeof ip === 'string' && typeof deviceId === 'string' && DEVICE_ID.test(deviceId)
    && typeof userAgent === 'string' && typeof acceptLanguage === 'string'
}

declare module 'h3' {
  interface H3EventContext {
    /** Set on every request by server/middleware/visitor.ts. */
    visitor: Visitor
  }
}
