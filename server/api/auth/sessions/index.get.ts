import type { SessionEntry } from '#shared/types/account'

const FIELDS = ['id', 'name', 'last_used_at', 'is_current']

export default defineEventHandler(async (event) => {
  const { data } = await laravel<{ data: SessionEntry[] }>(event, '/auth/sessions', { account: true })
  return { sessions: data.map(session => pickFields(session, FIELDS) as unknown as SessionEntry) }
})
