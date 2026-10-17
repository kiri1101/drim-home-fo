import type { IncomingHttpHeaders } from 'node:http'
import type { H3Event } from 'h3'
import type { Visitor } from '../utils/visitor'

/**
 * Works out who the visitor is, once per request, for every call to Laravel
 * (spec §1): the IP, a device id, the User-Agent and the Accept-Language.
 *
 * A page rendered on the server reaches our own /api routes through an
 * in-process call. That call has no socket, so no IP, and Nitro does not hand
 * it the outer request's context. So the outer request writes the visitor
 * into its own headers, which useRequestFetch() and useFetch() forward, signed
 * with a key only this process knows, and the inner request believes them
 * only with that key. Copies a visitor sends of those two headers are
 * stripped before anything reads them.
 */
export default defineEventHandler((event) => {
  const headers = event.node.req.headers
  const inherited = inheritedVisitor(headers)
  delete headers[VISITOR_HEADER]
  delete headers[VISITOR_KEY_HEADER]

  const visitor = inherited ?? visitorOf(event)
  event.context.visitor = visitor
  passOn(headers, visitor)
})

function visitorOf(event: H3Event): Visitor {
  const device = deviceIdFrom(getCookie(event, DEVICE_COOKIE))
  if (device.isNew) {
    setCookie(event, DEVICE_COOKIE, device.id, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: DEVICE_COOKIE_MAX_AGE })
  }
  // X-Forwarded-For only behind a reverse proxy we run (NUXT_TRUST_PROXY), or anyone could choose their IP through us.
  const forwarded = useRuntimeConfig(event).trustProxy ? forwardedClientIp(getHeader(event, 'x-forwarded-for')) : undefined
  return {
    ip: normaliseIp(forwarded ?? getRequestIP(event)),
    deviceId: device.id,
    userAgent: getHeader(event, 'user-agent') ?? '',
    acceptLanguage: getHeader(event, 'accept-language') ?? '',
  }
}

function passOn(headers: IncomingHttpHeaders, visitor: Visitor): void {
  headers[VISITOR_HEADER] = JSON.stringify(visitor)
  headers[VISITOR_KEY_HEADER] = INTERNAL_VISITOR_KEY
}
