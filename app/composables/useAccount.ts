import type { AccountSnapshot, SignInForm, SignUpForm } from '#shared/types/account'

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

  async function signIn(form: SignInForm): Promise<void> {
    account.value = (await $fetch('/api/auth/login', { method: 'POST', body: form })).account
  }

  async function signUp(form: SignUpForm): Promise<{ referralDropped: boolean }> {
    const answer = await $fetch('/api/auth/register', { method: 'POST', body: form })
    account.value = answer.account
    return { referralDropped: answer.referralDropped }
  }

  async function resendConfirmation(): Promise<void> {
    const answer = await $fetch('/api/auth/email/resend', { method: 'POST', body: {} })
    if (answer) {
      account.value = answer.account
    }
  }

  async function signOut(): Promise<void> {
    await $fetch('/api/auth/logout', { method: 'POST', body: {} })
    account.value = null
  }

  return { account: readonly(account), refresh, signIn, signUp, resendConfirmation, signOut }
}
