import { createError, type H3Event } from 'h3'
import type { UpstreamOutcome } from './upstream'
import type { Visitor } from './visitor'

export interface LaravelRequest {
  query?: string
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: Record<string, unknown> | FormData
  account?: boolean
  token?: string
  bytes?: boolean
  timeoutMs?: number
}

export async function laravel<T>(event: H3Event, path: string, request: LaravelRequest = {}): Promise<T> {
  const { query = '', method = 'GET', body, account = false, token: given, bytes = false } = request
  const { apiBase, apiTimeoutMs } = useRuntimeConfig(event)
  const headers = forwardedHeaders(event.context.visitor)
  if (account || given !== undefined) {
    const token = given ?? await accountToken(event)
    if (token === null) {
      throw createError({ statusCode: 401, statusMessage: 'Signed out' })
    }
    headers.Authorization = `Bearer ${token}`
  }

  const started = performance.now()
  try {
    return await $fetch<unknown>(`${apiBase}/api/v1${path}${query === '' ? '' : `?${query}`}`, {
      method,
      body,
      timeout: Number(request.timeoutMs ?? apiTimeoutMs),
      responseType: bytes ? 'arrayBuffer' : 'json',
      retry: 0,
      headers,
    }) as T
  } catch (error) {
    const outcome = outcomeOf(error)
    if (isUpstreamFailure(outcome)) {
      console.error(upstreamLogLine(method, path, outcome, performance.now() - started))
    }
    if (outcome.kind === 'response' && outcome.status === 429 && outcome.retryAfter !== null) {
      event.node.res.setHeader('Retry-After', outcome.retryAfter)
    }
    if (account && refusesAccount(outcome)) {
      await endAccountSession(event)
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
