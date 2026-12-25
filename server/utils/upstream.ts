import { createError, type H3Error } from 'h3'

/** What a call to Laravel came back with, or that nothing came back. */
export type UpstreamOutcome =
  | { kind: 'response', status: number, body: unknown, retryAfter: string | null }
  | { kind: 'timeout' }
  | { kind: 'unreachable' }

/** Laravel's error fields that travel on to the page. C2's forms and C5's gates read them as they are. */
export interface UpstreamErrorData {
  message?: string
  code?: string
  errors?: Record<string, string[]>
  meta?: Record<string, unknown>
  /** Seconds, from the Retry-After of a 429. */
  retry_after?: string
}

/**
 * The error the Nuxt server answers for a failed call to Laravel (spec §3).
 *
 * A 4xx keeps its status and Laravel's own fields, so a later form can show
 * Laravel's field errors as they are; a 429 keeps its Retry-After. A 5xx, a
 * Laravel that cannot be reached and one that is too slow become gateway
 * errors: what failed was upstream, not the visitor's request, and Laravel's
 * own error page is never passed on.
 */
export function upstreamError(outcome: UpstreamOutcome): H3Error<UpstreamErrorData> {
  if (outcome.kind === 'timeout') {
    return createError({ statusCode: 504, statusMessage: 'Upstream timeout' })
  }
  if (outcome.kind === 'unreachable') {
    return createError({ statusCode: 503, statusMessage: 'Upstream unreachable' })
  }
  if (outcome.status >= 500) {
    return createError({ statusCode: 502, statusMessage: 'Upstream error' })
  }
  const data = laravelErrorData(outcome.body)
  if (outcome.status === 429 && outcome.retryAfter !== null) {
    data.retry_after = outcome.retryAfter
  }
  return createError<UpstreamErrorData>({ statusCode: outcome.status, statusMessage: 'Upstream refused', data })
}

/**
 * One line per failed call for the server log: the method, the path without
 * its query, what happened and how long it took (#28 item 5). Never a header,
 * a cookie or a token, and no query string, which carries what a visitor typed.
 */
export function upstreamLogLine(method: string, path: string, outcome: UpstreamOutcome, durationMs: number): string {
  const what = outcome.kind === 'response' ? String(outcome.status) : outcome.kind
  return `[laravel] ${method} ${path.split('?')[0]} ${what} ${Math.round(durationMs)}ms`
}

/** Worth a log line: Laravel or the link failed, or a visitor was throttled. A 404 or a 422 is an answer, not a failure. */
export function isUpstreamFailure(outcome: UpstreamOutcome): boolean {
  return outcome.kind !== 'response' || outcome.status >= 500 || outcome.status === 429
}

export function refusesAccount(outcome: UpstreamOutcome): boolean {
  return outcome.kind === 'response' && (outcome.status === 401 || (outcome.status === 403 && laravelErrorData(outcome.body).code === 'ACCOUNT_SUSPENDED'))
}

/** Laravel's error fields, picked from a body that may be anything: JSON, an HTML error page, nothing. */
function laravelErrorData(body: unknown): UpstreamErrorData {
  const data: UpstreamErrorData = {}
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return data
  }
  const { message, code, errors, meta } = body as Record<string, unknown>
  if (typeof message === 'string') {
    data.message = message
  }
  if (typeof code === 'string') {
    data.code = code
  }
  if (isFieldErrors(errors)) {
    data.errors = errors
  }
  if (typeof meta === 'object' && meta !== null && !Array.isArray(meta)) {
    data.meta = meta as Record<string, unknown>
  }
  return data
}

function isFieldErrors(value: unknown): value is Record<string, string[]> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.values(value).every(list => Array.isArray(list) && list.every(item => typeof item === 'string'))
}
