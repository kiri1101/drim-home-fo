import type { AccountSnapshot, EmailChangeForm, ProfileChanges, SignInForm, SignUpForm, UserPayload } from '#shared/types/account'

interface AccountAnswer { account: AccountSnapshot, user: UserPayload }

const isSignedOut = (error: unknown): boolean => (error as { statusCode?: number } | null)?.statusCode === 401

export function useAccount() {
  const account = useState<AccountSnapshot | null>('account', () => null)
  const details = useState<UserPayload | null>('account-details', () => null)
  const failure = useState<string | null>('account-failure', () => null)
  const signOutFailed = useState('account-sign-out-failed', () => false)

  function take(answer: AccountAnswer | null | undefined): void {
    if (answer) {
      account.value = answer.account
      details.value = answer.user
      failure.value = null
    }
  }

  function forget(): void {
    account.value = null
    details.value = null
    failure.value = null
    signOutFailed.value = false
  }

  async function asAccount<T>(request: Promise<T>): Promise<T> {
    try {
      return await request
    } catch (error) {
      if (isSignedOut(error)) {
        forget()
      }
      throw error
    }
  }

  async function refresh(): Promise<void> {
    const before = account.value
    failure.value = null
    try {
      const answer = await $fetch<AccountAnswer>('/api/auth/account')
      if (account.value === before) {
        take(answer)
      }
    } catch (error) {
      if (account.value !== before) {
        return
      }
      if (isSignedOut(error)) {
        forget()
      } else {
        failure.value = formFailure(error).message
      }
    }
  }

  async function signIn(form: SignInForm): Promise<void> {
    const answer = await $fetch('/api/auth/login', { method: 'POST', body: form })
    forget()
    account.value = answer.account
  }

  async function signUp(form: SignUpForm): Promise<{ referralDropped: boolean }> {
    const answer = await $fetch('/api/auth/register', { method: 'POST', body: form })
    forget()
    account.value = answer.account
    return { referralDropped: answer.referralDropped }
  }

  async function resendConfirmation(): Promise<void> {
    take(await asAccount($fetch<AccountAnswer | null>('/api/auth/email/resend', { method: 'POST', body: {} })))
  }

  async function updateProfile(changes: ProfileChanges): Promise<void> {
    take(await asAccount($fetch<AccountAnswer | null>('/api/auth/profile', { method: 'PATCH', body: changes })))
  }

  async function changeEmail(form: EmailChangeForm): Promise<void> {
    take(await asAccount($fetch<AccountAnswer | null>('/api/auth/email/change', { method: 'POST', body: form })))
  }

  async function signOut(): Promise<void> {
    signOutFailed.value = false
    try {
      await $fetch('/api/auth/logout', { method: 'POST', body: {} })
    } catch (error) {
      signOutFailed.value = true
      throw error
    }
    forget()
  }

  async function signOutEverywhere(): Promise<void> {
    await asAccount($fetch('/api/auth/logout-everywhere', { method: 'POST', body: {} }))
    forget()
  }

  return {
    account: readonly(account),
    details: computed(() => details.value),
    failure: readonly(failure),
    signOutFailed: readonly(signOutFailed),
    asAccount, refresh, signIn, signUp, resendConfirmation, updateProfile, changeEmail, signOut, signOutEverywhere,
  }
}
