import { createError, type H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, registerEndpoint } from '@nuxt/test-utils/runtime'
import type { RouteLocationNormalized } from 'vue-router'
import type { AccountSnapshot } from '#shared/types/account'
import signedIn from '~/middleware/signed-in'
import signedOut from '~/middleware/signed-out'
import accountRefresh from '~/plugins/account-refresh.client'

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

const AICHA: AccountSnapshot = { firstName: 'Aïcha', role: 'renter', emailConfirmed: false, publishing: null }
const CONFIRMED: AccountSnapshot = { ...AICHA, emailConfirmed: true }

let answer: () => unknown
let logout: (event: H3Event) => unknown
registerEndpoint('/api/auth/account', () => answer())
registerEndpoint('/api/auth/login', { method: 'POST', handler: () => ({ account: CONFIRMED }) })
registerEndpoint('/api/auth/logout', { method: 'POST', handler: event => logout(event) })

const state = () => useState<AccountSnapshot | null>('account')
const refuse = (statusCode: number, data?: Record<string, unknown>) => () => {
  throw createError({ statusCode, data })
}

beforeEach(() => {
  navigateToMock.mockReset()
  state().value = AICHA
  answer = () => ({ account: CONFIRMED, user: {} })
  logout = () => ({ sessionLeftOpen: false })
})

describe('useAccount', () => {
  it('takes what the server now says about the account', async () => {
    await useAccount().refresh()

    expect(useAccount().account.value).toEqual(CONFIRMED)
  })

  it('is signed out when the server no longer accepts the session', async () => {
    answer = refuse(401)
    await useAccount().refresh()

    expect(useAccount().account.value).toBeNull()
    expect(useAccount().suspended.value).toBe(false)
  })

  it('is signed out with a reason when the account is suspended, until the next sign-in', async () => {
    answer = refuse(403, { code: 'ACCOUNT_SUSPENDED' })
    await useAccount().refresh()

    expect(useAccount().account.value).toBeNull()
    expect(useAccount().suspended.value).toBe(true)
    await useAccount().signIn({ email: 'a@example.test', password: 'secret' })
    expect(useAccount().suspended.value).toBe(false)
  })

  it('stays signed in when an action is refused for another reason', async () => {
    answer = refuse(403, { code: 'EMAIL_VERIFICATION_REQUIRED' })
    await useAccount().refresh()

    expect(useAccount().account.value).toEqual(AICHA)
    expect(useAccount().suspended.value).toBe(false)
  })

  it('stays signed in when the server is only unavailable', async () => {
    answer = refuse(503)
    await useAccount().refresh()

    expect(useAccount().account.value).toEqual(AICHA)
  })

  it('ignores an answer that arrives after signing out', async () => {
    let release = () => {}
    const asked = new Promise<void>((resolveAsked) => {
      answer = () => {
        resolveAsked()
        return new Promise((resolve) => {
          release = () => resolve({ account: CONFIRMED, user: {} })
        })
      }
    })
    const refreshing = useAccount().refresh()
    await asked
    await useAccount().signOut()
    release()
    await refreshing

    expect(useAccount().account.value).toBeNull()
  })

  it.each([true, false])('signs out and remembers whether a session was left open: %s, until the next sign-in', async (sessionLeftOpen) => {
    logout = () => ({ sessionLeftOpen })
    await useAccount().signOut()

    expect(useAccount().account.value).toBeNull()
    expect(useAccount().sessionLeftOpen.value).toBe(sessionLeftOpen)
    await useAccount().signIn({ email: 'a@example.test', password: 'secret' })
    expect(useAccount().sessionLeftOpen.value).toBe(false)
  })

  it('stays signed in when signing out fails', async () => {
    logout = refuse(500)

    await expect(useAccount().signOut()).rejects.toThrow()
    expect(useAccount().account.value).toEqual(AICHA)
  })
})

describe('the refresh after a full page load', () => {
  it.each([[AICHA, 1], [null, 0]])('with %j in the page, asks the server %i time(s), once mounted', async (rendered, times) => {
    const asked = vi.fn(() => ({ account: CONFIRMED, user: {} }))
    const hook = vi.fn()
    answer = asked
    state().value = rendered
    accountRefresh({ hook } as unknown as Parameters<typeof accountRefresh>[0])
    expect(hook).toHaveBeenCalledExactlyOnceWith('app:mounted', expect.any(Function))
    hook.mock.calls[0]![1]()
    await vi.waitFor(() => expect(state().value).toEqual(rendered && CONFIRMED))

    expect(asked).toHaveBeenCalledTimes(times)
  })
})

describe('the signed-in middleware', () => {
  const compte = { fullPath: '/compte?onglet=sessions' } as RouteLocationNormalized

  it('sends a signed-out visitor to sign in, and remembers the page', () => {
    state().value = null
    signedIn(compte, compte)

    expect(navigateToMock).toHaveBeenCalledExactlyOnceWith({ path: '/connexion', query: { retour: '/compte?onglet=sessions' } })
  })

  it('lets a signed-in user through', () => {
    signedIn(compte, compte)

    expect(navigateToMock).not.toHaveBeenCalled()
  })
})

describe('the sign-in and sign-up pages', () => {
  const to = (fullPath: string, query: Record<string, string> = {}) => ({ path: '/connexion', fullPath, query }) as unknown as RouteLocationNormalized

  it.each([
    [{ retour: '/annonce/abc' }, '/annonce/abc'],
    [{ retour: '//evil.example' }, '/'],
    [{}, '/'],
  ])('with %j send someone already signed in to %s', (query, page) => {
    signedOut(to('/connexion', query), to('/'))

    expect(navigateToMock).toHaveBeenCalledExactlyOnceWith(page)
  })

  it('stay open to a visitor, and after a new password', () => {
    signedOut(to('/connexion', { reinitialise: '1' }), to('/'))
    state().value = null
    signedOut(to('/connexion'), to('/'))

    expect(navigateToMock).not.toHaveBeenCalled()
  })
})
