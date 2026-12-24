import type { AccountSnapshot } from '#shared/types/account'

export function useAccount() {
  const account = useState<AccountSnapshot | null>('account', () => null)

  async function refresh(): Promise<void> {
    const before = account.value
    const now = await $fetch<{ account: AccountSnapshot }>('/api/auth/account')
      .then(answer => answer.account)
      .catch((error: { statusCode?: number }) => error.statusCode === 401 ? null : before)
    if (account.value === before) {
      account.value = now
    }
  }

  async function signOut(): Promise<void> {
    await $fetch('/api/auth/logout', { method: 'POST', body: {} })
    account.value = null
  }

  return { account: readonly(account), refresh, signOut }
}
