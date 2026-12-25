import type { H3Event } from 'h3'
import type { AccountSnapshot, UserPayload } from '#shared/types/account'

export interface AccountAnswer {
  account: AccountSnapshot
  user: UserPayload
}

const USER_FIELDS = ['id', 'first_name', 'last_name', 'email', 'phone', 'email_verified_at', 'pending_email', 'roles', 'publishing', 'profile', 'zones', 'zone_proposals']

export async function currentAccount(event: H3Event): Promise<AccountAnswer> {
  const { data } = await laravel<{ data: UserPayload }>(event, '/auth/me', { account: true })
  return { account: await refreshAccount(event, data), user: pickFields(data, USER_FIELDS) as unknown as UserPayload }
}

export function accountAfterAction(event: H3Event): Promise<AccountAnswer | null> {
  return currentAccount(event).catch(() => null)
}
