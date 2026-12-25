import { createError, readBody, type H3Event } from 'h3'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import SignIn from '~/pages/connexion.vue'
import EmailConfirmed from '~/pages/email-confirme.vue'
import EmailChanged from '~/pages/email-modifie.vue'
import ForgotPassword from '~/pages/mot-de-passe-oublie.vue'
import NewPassword from '~/pages/nouveau-mot-de-passe.vue'
import { AICHA, errorOf, field, submit } from './forms'

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

const answers = { forgot: vi.fn<(event: H3Event) => unknown>(), reset: vi.fn<(event: H3Event) => unknown>(), resend: vi.fn<(event: H3Event) => unknown>(), account: vi.fn<(event: H3Event) => unknown>() }
registerEndpoint('/api/auth/password/forgot', { method: 'POST', handler: event => answers.forgot(event) })
registerEndpoint('/api/auth/password/reset', { method: 'POST', handler: event => answers.reset(event) })
registerEndpoint('/api/auth/email/resend', { method: 'POST', handler: event => answers.resend(event) })
registerEndpoint('/api/auth/account', event => answers.account(event))

const refuse = (statusCode: number, data?: Record<string, unknown>) => () => {
  throw createError({ statusCode, data })
}
const title = (page: VueWrapper) => page.get('main h1').text()
const linkTo = (page: VueWrapper, name: string) => page.findAll('main a').find(link => link.text() === name)?.attributes('href')
const buttons = (page: VueWrapper) => page.findAll('main button').map(button => button.text())

beforeEach(() => {
  navigateToMock.mockReset()
  for (const answer of Object.values(answers)) {
    answer.mockReset().mockReturnValue(null)
  }
  useState('account').value = null
  useCookie('drym_continue').value = null
})

describe('the forgotten password page', () => {
  it('gives the same confirmation whoever the address belongs to', async () => {
    let sent: unknown
    answers.forgot.mockImplementation(async (event) => {
      sent = await readBody(event)
      return null
    })
    const page = await mountSuspended(ForgotPassword, { route: '/mot-de-passe-oublie' })
    await field(page, 'Adresse e-mail').setValue('aicha@example.test')
    expect(page.find('[role="status"]').exists()).toBe(false)
    await submit(page)
    await vi.waitFor(() => expect(page.get('[role="status"]').text()).toContain('Si un compte existe pour cette adresse, un lien vous a été envoyé.'))

    expect(sent).toEqual({ email: 'aicha@example.test' })
  })

  it('does not claim a link was sent when the service is down', async () => {
    answers.forgot.mockImplementation(refuse(503))
    const page = await mountSuspended(ForgotPassword, { route: '/mot-de-passe-oublie' })
    await submit(page)
    await vi.waitFor(() => expect(page.get('[role="alert"]').text()).toContain('momentanément indisponible'))

    expect(page.find('[role="status"]').exists()).toBe(false)
  })
})

describe('the new password page', () => {
  const LINK = '/nouveau-mot-de-passe?token=jeton&email=aicha@example.test'

  async function filled() {
    const page = await mountSuspended(NewPassword, { route: LINK })
    await field(page, 'Nouveau mot de passe').setValue('un-nouveau-secret')
    await field(page, 'Confirmer le mot de passe').setValue('un-nouveau-secret')
    return page
  }

  it('sends the link’s token with the new password, then asks to sign in', async () => {
    let sent: unknown
    answers.reset.mockImplementation(async (event) => {
      sent = await readBody(event)
      return null
    })
    const page = await filled()
    expect(page.text()).toContain('Pour le compte aicha@example.test.')
    await submit(page)
    await vi.waitFor(() => expect(navigateToMock).toHaveBeenCalledExactlyOnceWith('/connexion?reinitialise=1', { replace: true }))

    expect(sent).toEqual({ token: 'jeton', email: 'aicha@example.test', password: 'un-nouveau-secret', password_confirmation: 'un-nouveau-secret' })
  })

  it('signs this browser out when the reset ended its session', async () => {
    useState('account').value = AICHA
    answers.account.mockImplementation(refuse(401))
    await submit(await filled())
    await vi.waitFor(() => expect(navigateToMock).toHaveBeenCalled())

    expect(useAccount().account.value).toBeNull()
  })

  it('offers a new link when this one is no longer valid', async () => {
    answers.reset.mockImplementation(refuse(422, { code: 'INVALID_RESET_TOKEN' }))
    const page = await filled()
    expect(linkTo(page, 'Demander un nouveau lien')).toBeUndefined()
    await submit(page)
    await vi.waitFor(() => expect(page.get('[role="alert"]').text()).toBe('Ce lien de réinitialisation n’est plus valide.'))

    expect(linkTo(page, 'Demander un nouveau lien')).toBe('/mot-de-passe-oublie')
    expect(navigateToMock).not.toHaveBeenCalled()
  })

  it('shows what is wrong with the password under it', async () => {
    answers.reset.mockImplementation(refuse(422, { errors: { password: ['Les mots de passe ne correspondent pas.'] } }))
    const page = await filled()
    await submit(page)

    await vi.waitFor(() => expect(errorOf(page, 'Nouveau mot de passe')).toBe('Les mots de passe ne correspondent pas.'))
  })

  it.each(['', '?token=jeton', '?email=aicha@example.test', '?token=&email=', '?token=a&token=b&email=aicha@example.test'])('says the link is incomplete for %j', async (query) => {
    const page = await mountSuspended(NewPassword, { route: `/nouveau-mot-de-passe${query}` })

    expect(page.find('form').exists()).toBe(false)
    expect(page.text()).toContain('Ce lien n’est pas complet.')
    expect(linkTo(page, 'Mot de passe oublié')).toBe('/mot-de-passe-oublie')
  })
})

describe('the sign-in page after a new password', () => {
  it('confirms it, only then', async () => {
    const after = await mountSuspended(SignIn, { route: '/connexion?reinitialise=1' })
    expect(after.get('[role="status"]').text()).toContain('Votre mot de passe a été modifié. Connectez-vous.')
    const plain = await mountSuspended(SignIn, { route: '/connexion' })

    expect(plain.find('[role="status"]').exists()).toBe(false)
  })
})

describe('the confirmed email page', () => {
  const at = (query: string) => mountSuspended(EmailConfirmed, { route: `/email-confirme${query}` })

  it.each([
    ['?status=success', 'Adresse confirmée'],
    ['?status=already-verified', 'Votre adresse est déjà confirmée'],
    ['?status=invalid', 'Ce lien n’est plus valide'],
    ['?status=constructor', 'Ce lien n’est plus valide'],
    ['?status=success&status=success', 'Ce lien n’est plus valide'],
    ['', 'Ce lien n’est plus valide'],
  ])('for %j says "%s"', async (query, expected) => {
    expect(title(await at(query))).toBe(expected)
  })

  it('goes on to the page left at sign-up, once signed in', async () => {
    useState('account').value = AICHA
    useCookie('drym_continue').value = '/annonce/abc'
    const page = await at('?status=success')

    expect(linkTo(page, 'Continuer')).toBe('/annonce/abc')
    expect(linkTo(page, 'Se connecter')).toBeUndefined()
  })

  it('never goes on to another site', async () => {
    useState('account').value = AICHA
    useCookie('drym_continue').value = '//evil.example'

    expect(linkTo(await at('?status=success'), 'Continuer')).toBe('/')
  })

  it('asks someone on another device to sign in', async () => {
    const page = await at('?status=success')

    expect(linkTo(page, 'Se connecter')).toBe('/connexion')
    expect(linkTo(page, 'Continuer')).toBeUndefined()
  })

  it('sends a new link to a signed-in user, and offers sign-in to anyone else', async () => {
    const stranger = await at('?status=invalid')
    expect(buttons(stranger)).not.toContain('Recevoir un nouveau lien')
    expect(linkTo(stranger, 'Se connecter')).toBe('/connexion')

    useState('account').value = AICHA
    const page = await at('?status=invalid')
    await page.findAll('main button').find(button => button.text() === 'Recevoir un nouveau lien')!.trigger('click')
    await flushPromises()
    await vi.waitFor(() => expect(page.get('[role="status"]').text()).toContain('Un nouveau lien vous a été envoyé.'))
    expect(answers.resend).toHaveBeenCalledTimes(1)
  })

  it('does not claim a new link was sent when it was not', async () => {
    useState('account').value = AICHA
    answers.resend.mockImplementation(refuse(429, { retry_after: '30' }))
    const page = await at('?status=invalid')
    await page.findAll('main button').find(button => button.text() === 'Recevoir un nouveau lien')!.trigger('click')
    await vi.waitFor(() => expect(page.get('[role="alert"]').text()).toBe('Trop de tentatives. Réessayez dans 30 secondes.'))

    expect(page.find('[role="status"]').exists()).toBe(false)
  })
})

describe('the changed email page', () => {
  it.each([
    ['?status=success', 'Votre adresse a été modifiée', 'Mon compte', '/compte'],
    ['?status=cancelled', 'Le changement d’adresse a été annulé', 'Changer mon mot de passe', '/mot-de-passe-oublie'],
    ['?status=unavailable', 'Cette adresse n’est plus disponible', 'Mon compte', '/compte'],
    ['?status=invalid', 'Ce lien n’est plus valide', 'Mon compte', '/compte'],
    ['?status=nimporte', 'Ce lien n’est plus valide', 'Mon compte', '/compte'],
    ['', 'Ce lien n’est plus valide', 'Mon compte', '/compte'],
  ])('for %j says "%s"', async (query, expected, link, destination) => {
    const page = await mountSuspended(EmailChanged, { route: `/email-modifie${query}` })

    expect(title(page)).toBe(expected)
    expect(linkTo(page, link)).toBe(destination)
  })
})
