import type { AccountSnapshot, EmailChangeForm, ProfileChanges, SignInForm, SignUpForm, UserPayload } from '#shared/types/account'

interface AccountAnswer { account: AccountSnapshot, user: UserPayload }

interface Refusal { statusCode?: number, data?: { data?: { code?: string } } }

const isSuspended = (error: unknown): boolean => (error as Refusal | null)?.statusCode === 403 && (error as Refusal).data?.data?.code === 'ACCOUNT_SUSPENDED'
const isSignedOut = (error: unknown): boolean => (error as Refusal | null)?.statusCode === 401 || isSuspended(error)

export function useAccount() {
  const account = useState<AccountSnapshot | null>('account', () => null)
  const details = useState<UserPayload | null>('account-details', () => null)
  const failure = useState<string | null>('account-failure', () => null)
  const signOutFailed = useState('account-sign-out-failed', () => false)
  const sessionLeftOpen = useState('account-session-left-open', () => false)
  const suspended = useState('account-suspended', () => false)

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
    sessionLeftOpen.value = false
    suspended.value = false
  }

  function endFor(error: unknown): void {
    forget()
    suspended.value = isSuspended(error)
  }

  async function asAccount<T>(request: Promise<T>): Promise<T> {
    try {
      return await request
    } catch (error) {
      if (isSignedOut(error)) {
        endFor(error)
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
        endFor(error)
      } else {
        failure.value = formFailure(error).message
      }
    }
  }

  async function signIn(form: SignInForm): Promise<void> {
    suspended.value = false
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
      const answer = await $fetch('/api/auth/logout', { method: 'POST', body: {} })
      forget()
      sessionLeftOpen.value = answer.sessionLeftOpen
    } catch (error) {
      signOutFailed.value = true
      throw error
    }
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
    sessionLeftOpen: readonly(sessionLeftOpen),
    suspended: readonly(suspended),
    asAccount, refresh, signIn, signUp, resendConfirmation, updateProfile, changeEmail, signOut, signOutEverywhere,
  }
}
