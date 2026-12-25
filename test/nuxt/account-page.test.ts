import { createError, readBody, type H3Event } from 'h3'
import { enableAutoUnmount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import type { AccountSnapshot, SessionEntry, UserPayload } from '#shared/types/account'
import { snapshotFrom } from '#shared/utils/account'
import Account from '~/pages/compte.vue'
import { errorOf, field, hasField } from './forms'

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

const AKWA = { id: '11111111-1111-4111-8111-111111111111', name: 'Akwa' }
const RENTER: UserPayload = { id: 'u', first_name: 'Aïcha', last_name: 'Mbarga', email: 'aicha@example.test', phone: null, email_verified_at: '2026-12-01T00:00:00Z', pending_email: null, roles: ['renter'], publishing: null, profile: { country: null } }
const AGENT: UserPayload = { ...RENTER, roles: ['agent'], publishing: { enabled: false, status: 'awaiting_identity' }, profile: { country: null, agency_name: 'Élégance' }, zones: [AKWA], zone_proposals: [] }
const UNCONFIRMED: UserPayload = { ...RENTER, email_verified_at: null }
const SESSIONS: SessionEntry[] = [
  { id: 7, name: 'Safari · iOS', last_used_at: '2026-01-01T00:00:00Z', is_current: false },
  { id: 8, name: 'Chrome · Android', last_used_at: '2026-12-25T00:00:00Z', is_current: true },
]

let user: UserPayload
const answers = { account: vi.fn<(event: H3Event) => unknown>(), profile: vi.fn<(event: H3Event) => unknown>(), change: vi.fn<(event: H3Event) => unknown>(), close: vi.fn<(event: H3Event) => unknown>(), everywhere: vi.fn<(event: H3Event) => unknown>() }
registerEndpoint('/api/auth/account', event => answers.account(event))
registerEndpoint('/api/auth/profile', { method: 'PATCH', handler: event => answers.profile(event) })
registerEndpoint('/api/auth/email/change', { method: 'POST', handler: event => answers.change(event) })
registerEndpoint('/api/auth/sessions', () => ({ sessions: SESSIONS }))
registerEndpoint('/api/auth/sessions/7', { method: 'DELETE', handler: event => answers.close(event) })
registerEndpoint('/api/auth/logout-everywhere', { method: 'POST', handler: event => answers.everywhere(event) })
registerEndpoint('/api/locations/tree', () => ({ data: [] }))

const answerFor = (who: UserPayload) => ({ account: snapshotFrom(who), user: who })
const refuse = (statusCode: number, data?: Record<string, unknown>) => () => {
  throw createError({ statusCode, data })
}
const button = (page: VueWrapper, name: string) => page.findAll('main button').find(element => element.text() === name)
const account = () => useState<AccountSnapshot | null>('account')

async function open(who: UserPayload): Promise<VueWrapper> {
  user = who
  account().value = snapshotFrom(who)
  const page = await mountSuspended(Account, { route: '/compte' })
  await vi.waitFor(() => expect(hasField(page, 'Prénom')).toBe(true))
  return page
}

async function save(page: VueWrapper): Promise<void> {
  await page.get('form[data-form="profile"]').trigger('submit')
}

enableAutoUnmount(afterEach)

beforeEach(() => {
  clearNuxtData()
  navigateToMock.mockReset()
  useState('account-details').value = null
  useState('account-failure').value = null
  answers.account.mockReset().mockImplementation(() => answerFor(user))
  answers.profile.mockReset().mockImplementation(() => answerFor(user))
  answers.change.mockReset().mockImplementation(() => answerFor(user))
  answers.close.mockReset().mockReturnValue(null)
  answers.everywhere.mockReset().mockReturnValue(null)
})

describe('the profile', () => {
  it('explains why it can’t be edited yet', async () => {
    const page = await open(UNCONFIRMED)

    expect(page.get('.gate').text()).toContain('Confirmez votre adresse e-mail pour modifier votre profil.')
    expect(field(page, 'Prénom').element.matches(':disabled') || field(page, 'Prénom').element.closest('fieldset')?.disabled).toBe(true)
    expect(button(page, 'Enregistrer')).toBeUndefined()
  })

  it('sends only what changed', async () => {
    let sent: unknown
    const page = await open(RENTER)
    expect(page.find('.gate').exists()).toBe(false)
    await field(page, 'Téléphone').setValue('699000002')
    answers.profile.mockImplementation(async (event) => {
      sent = await readBody(event)
      return answerFor({ ...RENTER, phone: '699000002' })
    })
    await save(page)
    await vi.waitFor(() => expect(page.get('form[data-form="profile"] .notice[role="status"]').text()).toContain('Vos modifications sont enregistrées.'))

    expect(sent).toEqual({ phone: '699000002' })
  })

  it('never undoes a change made on another device while the page was open', async () => {
    let sent: unknown
    const page = await open({ ...AGENT, phone: '677000001' })
    await field(page, 'Nom de votre agence').setValue('Horizon')
    useState<UserPayload>('account-details').value = { ...AGENT, phone: '699000002', first_name: 'Awa' }
    await vi.waitFor(() => expect(field(page, 'Téléphone').element.value).toBe('699000002'))
    expect(field(page, 'Nom de votre agence').element.value).toBe('Horizon')
    answers.profile.mockImplementation(async (event) => {
      sent = await readBody(event)
      return answerFor(AGENT)
    })
    await save(page)

    await vi.waitFor(() => expect(sent).toEqual({ agency_name: 'Horizon' }))
  })

  it('shows what was saved, so that saving again sends nothing', async () => {
    const page = await open(RENTER)
    answers.profile.mockImplementation(() => answerFor({ ...RENTER, phone: '+237699000002' }))
    await field(page, 'Téléphone').setValue('699 000 002')
    await save(page)
    await vi.waitFor(() => expect(field(page, 'Téléphone').element.value).toBe('+237699000002'))
    await save(page)
    await vi.waitFor(() => expect(page.get('form[data-form="profile"] .notice[role="status"]').text()).toBe('Aucune modification à enregistrer.'))

    expect(answers.profile).toHaveBeenCalledTimes(1)
  })

  it('removes a phone number that is cleared', async () => {
    let sent: unknown
    const page = await open({ ...RENTER, phone: '677000001' })
    answers.profile.mockImplementation(async (event) => {
      sent = await readBody(event)
      return answerFor(RENTER)
    })
    await field(page, 'Téléphone').setValue('')
    await save(page)

    await vi.waitFor(() => expect(sent).toEqual({ phone: null }))
  })

  it('asks for nothing when nothing changed', async () => {
    const page = await open(RENTER)
    await save(page)
    await vi.waitFor(() => expect(page.get('form[data-form="profile"] .notice[role="status"]').text()).toBe('Aucune modification à enregistrer.'))

    expect(answers.profile).not.toHaveBeenCalled()
  })

  it('puts a refused name under its field, and doesn’t claim it was saved', async () => {
    const page = await open(AGENT)
    answers.profile.mockImplementation(refuse(422, { errors: { first_name: ['Votre nom ne peut plus être modifié.'] } }))
    await field(page, 'Prénom').setValue('Autre')
    await save(page)
    await vi.waitFor(() => expect(errorOf(page, 'Prénom')).toBe('Votre nom ne peut plus être modifié.'))

    expect(page.find('form[data-form="profile"] .notice[role="status"]').exists()).toBe(false)
  })

  it('shows an agent their agency, and a renter none', async () => {
    expect(field(await open(AGENT), 'Nom de votre agence').element.value).toBe('Élégance')
    useState('account-details').value = null

    expect(hasField(await open(RENTER), 'Nom de votre agence')).toBe(false)
  })
})

describe('an agent’s status', () => {
  it.each([
    ['awaiting_identity', 'En attente de vérification', 'Vous pouvez préparer vos annonces.'],
    ['enabled', 'Publication active', 'Vos annonces peuvent être publiées.'],
    ['suspended', 'Publication suspendue', 'Le motif est dans l’e-mail que nous vous avons envoyé. Vos brouillons sont conservés.'],
  ] as const)('for %s says "%s" and what comes next', async (status, label, next) => {
    const page = await open({ ...AGENT, publishing: { enabled: status === 'enabled', status } })

    expect(page.get('.status').text()).toContain(label)
    expect(page.get('.status').text()).toContain(next)
  })

  it('is not shown to a renter', async () => {
    expect((await open(RENTER)).find('.status').exists()).toBe(false)
  })
})

describe('the email address', () => {
  it('changes with the current password, and says the old one stays until confirmed', async () => {
    let sent: unknown
    const page = await open(UNCONFIRMED)
    answers.change.mockImplementation(async (event) => {
      sent = await readBody(event)
      return answerFor({ ...UNCONFIRMED, pending_email: 'nouvelle@example.test' })
    })
    await button(page, 'Modifier')!.trigger('click')
    await field(page, 'Nouvelle adresse e-mail').setValue('nouvelle@example.test')
    await field(page, 'Mot de passe actuel').setValue('secret-actuel')
    await page.get('form[data-form="email"]').trigger('submit')
    await vi.waitFor(() => expect(page.get('#adresse [role="status"]').text()).toContain('nouvelle@example.test'))

    expect(sent).toEqual({ email: 'nouvelle@example.test', password: 'secret-actuel' })
    expect(hasField(page, 'Mot de passe actuel')).toBe(false)
  })
})

describe('the sessions', () => {
  const rows = (page: VueWrapper) => page.findAll('.sessions li')

  it('marks the current one and lets the others be closed', async () => {
    const page = await open(RENTER)
    await vi.waitFor(() => expect(rows(page)).toHaveLength(2))
    expect(rows(page)[0]!.text()).toContain('Chrome · Android')
    expect(rows(page)[0]!.text()).toContain('Cet appareil')
    expect(rows(page)[0]!.find('button').exists()).toBe(false)
    await rows(page)[1]!.get('button').trigger('click')
    await vi.waitFor(() => expect(rows(page)).toHaveLength(1))

    expect(answers.close).toHaveBeenCalledTimes(1)
  })

  it('keeps a session that could not be closed', async () => {
    answers.close.mockImplementation(refuse(503))
    const page = await open(RENTER)
    await vi.waitFor(() => expect(rows(page)).toHaveLength(2))
    await rows(page)[1]!.get('button').trigger('click')
    await vi.waitFor(() => expect(page.get('#sessions [role="alert"]').text()).toContain('momentanément indisponible'))

    expect(rows(page)).toHaveLength(2)
  })

  it('signs out everywhere only once that is confirmed', async () => {
    const page = await open(RENTER)
    const inDialog = (name: string) => [...document.querySelectorAll<HTMLElement>('[role="alertdialog"] button')].find(element => element.textContent?.trim() === name)
    await button(page, 'Se déconnecter partout')!.trigger('click')
    await vi.waitFor(() => expect(inDialog('Annuler')).toBeDefined())
    inDialog('Annuler')!.click()
    await vi.waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeNull())
    expect(answers.everywhere).not.toHaveBeenCalled()
    await button(page, 'Se déconnecter partout')!.trigger('click')
    await vi.waitFor(() => expect(inDialog('Se déconnecter')).toBeDefined())
    inDialog('Se déconnecter')!.click()
    await vi.waitFor(() => expect(account().value).toBeNull())

    expect(answers.everywhere).toHaveBeenCalledTimes(1)
  })
})

describe('when the session or the service fails', () => {
  it('goes to sign in when the session ended elsewhere, and comes back here after', async () => {
    const page = await open(RENTER)
    answers.profile.mockImplementation(refuse(401))
    await field(page, 'Nom').setValue('Autre')
    await save(page)
    await vi.waitFor(() => expect(navigateToMock).toHaveBeenCalledWith({ path: '/connexion', query: { retour: '/compte' } }))

    expect(account().value).toBeNull()
  })

  it('says the account can’t be loaded, and tries again', async () => {
    user = RENTER
    account().value = snapshotFrom(RENTER)
    answers.account.mockImplementation(refuse(503))
    const page = await mountSuspended(Account, { route: '/compte' })
    await vi.waitFor(() => expect(page.get('main [role="alert"]').text()).toContain('momentanément indisponible'))
    answers.account.mockImplementation(() => answerFor(user))
    await button(page, 'Réessayer')!.trigger('click')

    await vi.waitFor(() => expect(hasField(page, 'Prénom')).toBe(true))
  })
})
