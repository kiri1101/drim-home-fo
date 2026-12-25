import { createError, readBody, type H3Event } from 'h3'
import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import SignUp from '~/pages/inscription.vue'
import { AICHA, errorOf, field, hasField, held, submit } from './forms'

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

const NDOGBONG = { id: '35f32803-c6b8-5459-becc-f272dbeee3f6', name: 'Ndogbong', aliases: ['Ndobong'], type: 'neighborhood', lat: null, lng: null, listing_count: 0 }
registerEndpoint('/api/locations/tree', () => ({ data: [{ id: 'cm', name: 'Cameroon', type: 'country', lat: null, lng: null, listing_count: 0, children: [NDOGBONG] }] }))

let sent: Record<string, unknown> | undefined
const answer = vi.fn<(event: H3Event) => unknown>()
registerEndpoint('/api/auth/register', {
  method: 'POST',
  handler: async (event) => {
    sent = await readBody(event)
    return answer(event)
  },
})

const RENTER = { role: 'renter', first_name: 'Aïcha', last_name: 'Mbarga', email: 'aicha@example.test', country_iso_code: 'CM', password: 'un-bon-secret', password_confirmation: 'un-bon-secret' }

async function filled(route = '/inscription') {
  const page = await mountSuspended(SignUp, { route, attachTo: document.body })
  await field(page, 'Prénom').setValue('Aïcha')
  await field(page, 'Nom').setValue('Mbarga')
  await field(page, 'Adresse e-mail').setValue('aicha@example.test')
  await field(page, 'Mot de passe').setValue('un-bon-secret')
  await field(page, 'Confirmer le mot de passe').setValue('un-bon-secret')
  return page
}

type Page = Awaited<ReturnType<typeof filled>>
const press = async (page: Page, label: string) => {
  await page.findAll('button').find(element => element.text() === label)!.trigger('click')
  await flushPromises()
}

enableAutoUnmount(afterEach)

beforeEach(() => {
  navigateToMock.mockReset()
  answer.mockReset().mockReturnValue({ account: AICHA, referralDropped: false })
  sent = undefined
  useState('account').value = null
})

describe('the sign-up page', () => {
  it('asks for no country, since the launch is in Cameroon only', async () => {
    const page = await filled()

    expect(page.text()).not.toContain('Pays')
    expect(page.find('[role="combobox"]').exists()).toBe(false)
  })

  it('remembers where to go on after the email is confirmed, and forgets an older place', async () => {
    await submit(await filled('/inscription?retour=/annonce/abc'))
    await vi.waitFor(() => expect(useCookie('drym_continue').value).toBe('/annonce/abc'))
    useState('account').value = null
    await submit(await filled('/inscription'))
    await vi.waitFor(() => expect(navigateToMock).toHaveBeenCalledWith('/'))

    expect(useCookie('drym_continue').value).toBeFalsy()
  })

  it('asks for no neighbourhood from a renter, and sends none', async () => {
    const page = await filled()
    expect(hasField(page, 'Vos quartiers')).toBe(false)
    expect(hasField(page, 'Nom de votre agence')).toBe(false)
    await submit(page)
    await vi.waitFor(() => expect(navigateToMock).toHaveBeenCalledExactlyOnceWith('/'))

    expect(sent).toEqual(RENTER)
    expect(useAccount().account.value).toEqual(AICHA)
  })

  it('shows the agent fields only when "Je suis agent" is chosen', async () => {
    const page = await filled()
    await press(page, 'Je suis agent')
    expect(hasField(page, 'Nom de votre agence')).toBe(true)
    expect(hasField(page, 'Vos quartiers')).toBe(true)
    await press(page, 'Je cherche un logement')

    expect(hasField(page, 'Nom de votre agence')).toBe(false)
    expect(hasField(page, 'Vos quartiers')).toBe(false)
  })

  it('opens on the agent form from a link meant for agents', async () => {
    expect(hasField(await filled('/inscription?role=agent'), 'Nom de votre agence')).toBe(true)
  })

  it('sends the agency and a proposed neighbourhood, even one still in its field', async () => {
    const page = await filled('/inscription?role=agent')
    await field(page, 'Nom de votre agence').setValue('Élégance Immobilier')
    await field(page, 'Téléphone').setValue('+237 699 00 00 00')
    await press(page, 'Mon quartier n’est pas dans la liste')
    await field(page, 'Nom de votre quartier').setValue('Cité des Palmiers')
    await submit(page)
    await vi.waitFor(() => expect(navigateToMock).toHaveBeenCalled())

    expect(sent).toEqual({ ...RENTER, role: 'agent', phone: '+237 699 00 00 00', agency_name: 'Élégance Immobilier', zone_coverage: [], zone_proposals: ['Cité des Palmiers'] })
  })

  it('sends one request however often the button is pressed', async () => {
    const { promise, release } = held()
    answer.mockImplementation(async () => {
      await promise
      return { account: AICHA, referralDropped: false }
    })
    const page = await filled()
    await submit(page)
    await submit(page)
    await submit(page)
    release()
    await vi.waitFor(() => expect(navigateToMock).toHaveBeenCalled())

    expect(answer).toHaveBeenCalledTimes(1)
  })

  it('shows Laravel’s message under the field it belongs to', async () => {
    answer.mockImplementation(() => {
      throw createError({ statusCode: 422, data: { errors: { email: ['Cette adresse e-mail est déjà utilisée.'], zone_coverage: ['Choisissez au moins un quartier.'] } } })
    })
    const page = await filled('/inscription?role=agent')
    await submit(page)
    await vi.waitFor(() => expect(errorOf(page, 'Adresse e-mail')).toBe('Cette adresse e-mail est déjà utilisée.'))

    expect(errorOf(page, 'Vos quartiers')).toBe('Choisissez au moins un quartier.')
    expect(errorOf(page, 'Prénom')).toBeUndefined()
    expect(document.activeElement).toBe(field(page, 'Adresse e-mail').element)
  })

  it('says why when Laravel refuses something the form does not show', async () => {
    answer.mockImplementation(() => {
      throw createError({ statusCode: 422, data: { errors: { device_name: ['Appareil refusé.'] } } })
    })
    const page = await filled()
    await submit(page)

    await vi.waitFor(() => expect(page.get('[role="alert"]').text()).toBe('Appareil refusé.'))
  })

  it('tells the user the referral code was not recognised', async () => {
    answer.mockReturnValue({ account: AICHA, referralDropped: true })
    const page = await filled('/inscription?parrain=ABCD2345&retour=/annonce/abc')
    await submit(page)
    await vi.waitFor(() => expect(page.text()).toContain('Le code de parrainage n’a pas été reconnu : votre compte a été créé sans.'))

    expect(sent).toEqual({ ...RENTER, referral_code: 'ABCD2345' })
    expect(page.find('form').exists()).toBe(false)
    expect(navigateToMock).not.toHaveBeenCalled()
    expect(page.findAll('a').find(link => link.text() === 'Continuer')?.attributes('href')).toBe('/annonce/abc')
  })
})
