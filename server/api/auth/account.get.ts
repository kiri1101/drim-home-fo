import type { UserPayload } from '#shared/types/account'

const USER_FIELDS = ['id', 'first_name', 'last_name', 'email', 'phone', 'email_verified_at', 'pending_email', 'roles', 'publishing', 'profile', 'zones', 'zone_proposals']

export default defineEventHandler(async (event) => {
  const { data } = await laravel<{ data: UserPayload }>(event, '/auth/me', { account: true })
  return { account: await refreshAccount(event, data), user: pickFields(data, USER_FIELDS) as unknown as UserPayload }
})
