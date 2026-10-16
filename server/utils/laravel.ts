import type { H3Event } from 'h3'
import type { UpstreamOutcome } from './upstream'
import type { Visitor } from './visitor'

/**
 * The only way the Nuxt server reaches Laravel (spec §1).
 *
 * Every call forwards the visitor, never this server. Laravel keys its rate
 * limits and the guest country fence on these headers, and believes them
 * because this server is one of its TRUSTED_PROXIES. A failure comes back as
 * the gateway error spec §3 sets out, and is logged in one line.
 *
 * @param path  Laravel's path under /api/v1, such as `/listings`
 * @param query a canonical query string (`toApiQuery()`), without its `?`
 */
export async function laravel<T>(event: H3Event, path: string, query = ''): Promise<T> {
  const { apiBase, apiTimeoutMs } = useRuntimeConfig(event)
  const started = performance.now()
  try {
    return await $fetch<unknown>(`${apiBase}/api/v1${path}${query === '' ? '' : `?${query}`}`, {
      timeout: Number(apiTimeoutMs),
      retry: 0,
      headers: forwardedHeaders(event.context.visitor),
    }) as T
  } catch (error) {
    const outcome = outcomeOf(error)
    if (isUpstreamFailure(outcome)) {
      console.error(upstreamLogLine('GET', path, outcome, performance.now() - started))
    }
    if (outcome.kind === 'response' && outcome.status === 429 && outcome.retryAfter !== null) {
      event.node.res.setHeader('Retry-After', outcome.retryAfter)
    }
    throw upstreamError(outcome)
  }
}

function forwardedHeaders(visitor: Visitor): Record<string, string> {
  const headers: Record<string, string> = { 'Accept': 'application/json', 'X-Device-Id': visitor.deviceId }
  if (visitor.ip !== '') {
    headers['X-Forwarded-For'] = visitor.ip
  }
  if (visitor.userAgent !== '') {
    headers['User-Agent'] = visitor.userAgent
  }
  if (visitor.acceptLanguage !== '') {
    headers['Accept-Language'] = visitor.acceptLanguage
  }
  return headers
}

/**
 * What came back, read off ofetch's error. A response means Laravel answered.
 * Otherwise the cause tells the timeout (ofetch aborts with an error named
 * TimeoutError) from a Laravel that could not be reached at all.
 */
function outcomeOf(error: unknown): UpstreamOutcome {
  const { response, data, cause } = (error ?? {}) as { response?: Response, data?: unknown, cause?: unknown }
  if (response instanceof Response) {
    return { kind: 'response', status: response.status, body: data, retryAfter: response.headers.get('retry-after') }
  }
  return (cause as { name?: unknown } | undefined)?.name === 'TimeoutError' ? { kind: 'timeout' } : { kind: 'unreachable' }
}
