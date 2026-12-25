import type { IdentityCheck } from '#shared/types/agent'

export default defineEventHandler(async (event) => {
  const { data } = await laravel<{ data: LaravelIdentityCheck | null }>(event, '/verification/status', { account: true })
  return { check: data === null ? null : identityCheckFrom(data) } satisfies { check: IdentityCheck | null }
})
