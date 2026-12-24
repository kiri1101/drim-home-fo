import type { UserPayload } from '#shared/types/account'
import type { UpstreamErrorData } from './upstream'

export interface AuthAnswer {
  data: UserPayload
  token: string
}

export function pickFields(body: unknown, fields: readonly string[]): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return {}
  }
  return Object.fromEntries(Object.entries(body).filter(([name]) => fields.includes(name)))
}

export function refusedOnlyFor(error: unknown, field: string): boolean {
  const { statusCode, data } = (error ?? {}) as { statusCode?: number, data?: UpstreamErrorData }
  const refused = Object.keys(data?.errors ?? {})
  return statusCode === 422 && refused.length === 1 && refused[0] === field
}
