import { createError, type H3Event } from 'h3'
import { enableAutoUnmount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import NavMenu from '~/components/NavMenu.vue'
import TopNav from '~/components/TopNav.vue'
import { AICHA } from './forms'

const resend = vi.fn<(event: H3Event) => unknown>()
const logout = vi.fn<(event: H3Event) => unknown>()
registerEndpoint('/api/auth/email/resend', { method: 'POST', handler: event => resend(event) })
registerEndpoint('/api/auth/logout', { method: 'POST', handler: event => logout(event) })

const CONFIRMED = { ...AICHA, emailConfirmed: true }
const signedInAs = (account: unknown) => {
  useState('account').value = account
}
const bar = (route = '/') => mountSuspended(TopNav, { props: { variant: 'account' }, route })
const inPage = (selector: string, text: string) => [...document.querySelectorAll<HTMLElement>(selector)].find(element => element.textContent?.trim() === text)

enableAutoUnmount(afterEach)

beforeEach(() => {
  resend.mockReset().mockReturnValue(null)
  logout.mockReset().mockReturnValue({ sessionLeftOpen: false })
  signedInAs(null)
  useState('account-suspended').value = false
  useState('account-details').value = null
})

describe('the top bar', () => {
  it('shows "Se connecter" to a visitor and the first name to a signed-in user', async () => {
    const page = await bar()
    expect(page.text()).toContain('Se connecter')
    signedInAs(CONFIRMED)
    await nextTick()

    expect(page.text()).toContain('Aïcha')
    expect(page.text()).not.toContain('Se connecter')
  })

  it('opens the account and signs out from the first name', async () => {
    signedInAs(CONFIRMED)
    const page = await bar()
    await page.get('button[aria-haspopup="menu"]').trigger('click')
    await vi.waitFor(() => expect(inPage('[role="menu"] a', 'Mon compte')?.getAttribute('href')).toBe('/compte'))
    inPage('[role="menu"] button', 'Se déconnecter')!.click()
    await vi.waitFor(() => expect(useAccount().account.value).toBeNull())

    expect(logout).toHaveBeenCalledTimes(1)
  })

  it('says why a suspended account was signed out', async () => {
    const page = await bar()
    expect(page.find('[role="alert"]').exists()).toBe(false)
    useState('account-suspended').value = true
    await nextTick()

    expect(page.get('[role="alert"]').text()).toBe('Votre compte est suspendu. Contactez-nous si vous pensez qu’il s’agit d’une erreur.')
  })

  it('warns after a sign-out that left the session open, and not after a complete one', async () => {
    signedInAs(CONFIRMED)
    const page = await bar()
    await useAccount().signOut()
    await nextTick()
    expect(page.find('[role="alert"]').exists()).toBe(false)

    signedInAs(CONFIRMED)
    logout.mockReturnValue({ sessionLeftOpen: true })
    await useAccount().signOut()
    await nextTick()

    expect(page.get('[role="alert"]').text()).toContain('Vous êtes déconnecté de cet appareil, mais')
  })

  it('says so when signing out fails', async () => {
    signedInAs(CONFIRMED)
    logout.mockImplementation(() => {
      throw createError({ statusCode: 500 })
    })
    const page = await bar()
    await useAccount().signOut().catch(() => undefined)
    await nextTick()

    expect(page.get('[role="alert"]').text()).toContain('vous êtes toujours connecté')
  })

  it('offers "Mon compte" and "Se déconnecter" in the mobile menu when signed in', async () => {
    signedInAs(CONFIRMED)
    const menu = await mountSuspended(NavMenu)
    await menu.get('button').trigger('click')
    await vi.waitFor(() => expect(inPage('.navmenu__link', 'Mon compte')?.getAttribute('href')).toBe('/compte'))
    expect(inPage('.navmenu__link', 'Se connecter')).toBeUndefined()
    expect(inPage('.navmenu__link', 'Créer un compte')).toBeUndefined()
    inPage('.navmenu__link', 'Se déconnecter')!.click()

    await vi.waitFor(() => expect(useAccount().account.value).toBeNull())
  })
})

describe('the confirmation banner', () => {
  it('shows only until the email is confirmed', async () => {
    const page = await bar()
    expect(page.find('.banner').exists()).toBe(false)
    signedInAs(AICHA)
    await nextTick()
    expect(page.get('.banner').text()).toContain('Confirmez votre adresse e-mail.')
    signedInAs(CONFIRMED)
    await nextTick()

    expect(page.find('.banner').exists()).toBe(false)
  })

  it('stays away from the page that says the address is confirmed', async () => {
    signedInAs(AICHA)

    expect((await bar('/email-confirme?status=success')).find('.banner').exists()).toBe(false)
  })

  it('says a new link was sent only when it was', async () => {
    signedInAs(AICHA)
    resend.mockImplementationOnce(() => {
      throw createError({ statusCode: 503 })
    })
    const page = await bar()
    await page.get('.banner button').trigger('click')
    await vi.waitFor(() => expect(page.get('.banner [role="alert"]').text()).toContain('momentanément indisponible'))
    expect(page.find('.banner [role="status"]').exists()).toBe(false)
    await page.get('.banner button').trigger('click')

    await vi.waitFor(() => expect(page.get('.banner [role="status"]').text()).toContain('Un nouveau lien vous a été envoyé.'))
  })
})
