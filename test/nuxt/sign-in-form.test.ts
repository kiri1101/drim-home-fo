import { createError, readBody, type H3Event } from 'h3'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import SignIn from '~/pages/connexion.vue'
import { AICHA, errorOf, field, held, submit } from './forms'

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

const login = vi.fn<(event: H3Event) => unknown>()
registerEndpoint('/api/auth/login', { method: 'POST', handler: event => login(event) })

const refuse = (statusCode: number, data?: Record<string, unknown>) => () => {
  throw createError({ statusCode, data })
}

async function filled(route = '/connexion') {
  const page = await mountSuspended(SignIn, { route })
  await field(page, 'Adresse e-mail').setValue('aicha@example.test')
  await field(page, 'Mot de passe').setValue('un-bon-secret')
  return page
}

const button = (page: Awaited<ReturnType<typeof filled>>) => page.get<HTMLButtonElement>('form button[type="submit"]')

beforeEach(() => {
  vi.useRealTimers()
  navigateToMock.mockReset()
  login.mockReset().mockReturnValue({ account: AICHA })
  useState('account').value = null
})

describe('the sign-in page', () => {
  it('sends the address and the password, and the page is signed in', async () => {
    let sent: unknown
    login.mockImplementation(async (event) => {
      sent = await readBody(event)
      return { account: AICHA }
    })
    await submit(await filled())
    await vi.waitFor(() => expect(navigateToMock).toHaveBeenCalled())

    expect(sent).toEqual({ email: 'aicha@example.test', password: 'un-bon-secret' })
    expect(useAccount().account.value).toEqual(AICHA)
  })

  it('sends one request however often the button is pressed', async () => {
    const { promise, release } = held()
    login.mockImplementation(async () => {
      await promise
      return { account: AICHA }
    })
    const page = await filled()
    await submit(page)
    await submit(page)
    await submit(page)
    expect(button(page).element.disabled).toBe(true)
    release()
    await vi.waitFor(() => expect(navigateToMock).toHaveBeenCalled())

    expect(login).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['/connexion?retour=/annonce/abc%3Fphoto%3D2', '/annonce/abc?photo=2'],
    ['/connexion?retour=//evil.example', '/'],
    ['/connexion', '/'],
  ])('from %s, goes to %s after signing in', async (route, destination) => {
    await submit(await filled(route))
    await vi.waitFor(() => expect(navigateToMock).toHaveBeenCalledExactlyOnceWith(destination))
  })

  it('keeps the page to come back to when creating an account instead', async () => {
    const page = await filled('/connexion?retour=/annonce/abc')
    const link = page.findAll('form a, .linkline a').find(element => element.text() === 'Créer un compte')

    expect(link?.attributes('href')).toBe('/inscription?retour=/annonce/abc')
  })

  it('shows Laravel’s message under the field it belongs to', async () => {
    login.mockImplementation(refuse(422, { errors: { email: ['Ces identifiants ne correspondent à aucun compte.'] } }))
    const page = await filled()
    await submit(page)
    await vi.waitFor(() => expect(errorOf(page, 'Adresse e-mail')).toBe('Ces identifiants ne correspondent à aucun compte.'))

    expect(field(page, 'Adresse e-mail').attributes('aria-invalid')).toBe('true')
    expect(errorOf(page, 'Mot de passe')).toBeUndefined()
    expect(navigateToMock).not.toHaveBeenCalled()
  })

  it('keeps the form and says the service is down when Laravel is unreachable', async () => {
    login.mockImplementation(refuse(503))
    const page = await filled()
    await submit(page)
    await vi.waitFor(() => expect(page.get('[role="alert"]').text()).toContain('Le service est momentanément indisponible.'))

    expect(field(page, 'Adresse e-mail').element.value).toBe('aicha@example.test')
    expect(field(page, 'Mot de passe').element.value).toBe('un-bon-secret')
    expect(page.text()).not.toContain('identifiants')
    expect(button(page).element.disabled).toBe(false)
  })

  it('waits as long as Laravel asks before another try', async () => {
    login.mockImplementation(refuse(429, { retry_after: '45' }))
    const page = await filled()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await submit(page)
    await vi.waitFor(() => expect(page.get('[role="alert"]').text()).toBe('Trop de tentatives. Réessayez dans 45 secondes.'))
    expect(button(page).element.disabled).toBe(true)

    await vi.advanceTimersByTimeAsync(43_000)
    expect(button(page).element.disabled).toBe(true)
    await vi.advanceTimersByTimeAsync(3_000)
    await flushPromises()
    expect(button(page).element.disabled).toBe(false)
    expect(page.find('[role="alert"]').exists()).toBe(false)
  })

  it('can show the password that was typed', async () => {
    const page = await filled()
    const toggle = page.get('button[aria-label="Afficher le mot de passe"]')
    expect(field(page, 'Mot de passe').element.type).toBe('password')
    await toggle.trigger('click')

    expect(field(page, 'Mot de passe').element.type).toBe('text')
    expect(toggle.attributes('aria-label')).toBe('Masquer le mot de passe')
  })

  it('cannot put the password in the address bar when submitted before the page is ready', async () => {
    const page = await filled()

    expect(page.get('form').attributes('method')).toBe('post')
    expect(page.findAll('form [name]')).toEqual([])
  })
})
