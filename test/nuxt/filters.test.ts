import { afterEach, describe, expect, it, vi } from 'vitest'
import { createError, getQuery } from 'h3'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import FilterBar from '~/components/FilterBar.vue'
import FilterSheet from '~/components/FilterSheet.vue'

const APT = '0ce78c3a-e2dc-4b1e-ae72-4c727ce1f570'
const PARKING = 'f9d12892-d2f3-443f-8d01-c767841e65a4'
const MAKEPE = '1ceb380f-f9f6-44cd-ab3e-e0b525a903da'
const propertyTypes = [{ id: APT, name: 'Apartment', description: null }]
const amenities = [{ id: 'cat', name: 'Luxury', amenities: [{ id: PARKING, name: 'Parking' }] }]
const names = { locations: new Map([[MAKEPE, 'Makepe']]), propertyTypes: new Map([[APT, 'Apartment']]), amenities: new Map([[PARKING, 'Parking']]) }

describe('FilterBar', () => {
  it('states each active filter on its chip and counts them on the sheet button', async () => {
    const bar = await mountSuspended(FilterBar, { props: { names, query: { type: 'rent', property_type_id: APT, min_bedrooms: 1, max_bedrooms: 1, max_price: 100000 } } })
    const chips = bar.findAll('.chip').map(chip => chip.text())
    expect(chips).toEqual(expect.arrayContaining(['Apartment', '1 chambre', 'Moins de 100 000', 'Tri : Plus récentes']))
    expect(bar.find('.filters__count').text()).toBe('3')
  })

  it('offers "Meublé" only when renting', async () => {
    const sale = await mountSuspended(FilterBar, { props: { names, query: { type: 'sale' } } })
    expect(sale.findAll('.chip').map(chip => chip.text())).not.toContain('Meublé')
  })

  it('opens the sheet on the group a chip names', async () => {
    const bar = await mountSuspended(FilterBar, { props: { names, query: { type: 'rent' } } })
    await bar.findAll('.chip').find(chip => chip.text() === 'Chambres')!.trigger('click')
    expect(bar.emitted('open')?.at(-1)).toEqual(['bedrooms'])
  })
})

describe('FilterSheet', () => {
  const base = { open: true, propertyTypes, amenities, query: { type: 'rent' as const, location_id: MAKEPE } }

  // PrimeVue's Dialog teleports to <body>, outside the mounted wrapper: query the document.
  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')
  const button = (label: string) => [...(dialog()?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    .find(element => element.textContent?.trim() === label)
  const press = async (label: string) => {
    button(label)!.click()
    await flushPromises()
  }
  const submit = async () => {
    dialog()!.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await flushPromises()
  }
  const open = async (props: Record<string, unknown> = base) => {
    const sheet = await mountSuspended(FilterSheet, { props: props as unknown as typeof base, attachTo: document.body })
    await flushPromises()
    return sheet
  }

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('opens as a modal dialog named by its heading', async () => {
    await open()
    expect(dialog()?.getAttribute('aria-modal')).toBe('true')
    expect(dialog()?.getAttribute('aria-labelledby')).toBe('filtersheet-title')
    expect(document.getElementById('filtersheet-title')?.textContent).toBe('Filtres')
  })

  it('applies the chosen type and bedrooms, keeping the location', async () => {
    const sheet = await open()
    await press('Apartment')
    await press('1')
    await submit()
    expect(sheet.emitted('apply')?.at(-1)).toEqual([{ type: 'rent', location_id: MAKEPE, property_type_id: APT, min_bedrooms: 1, max_bedrooms: 1 }])
  })

  it('clears everything except the market and the location', async () => {
    const sheet = await open({ ...base, query: { ...base.query, amenity_ids: [PARKING], is_furnished: true } })
    await press('Tout effacer')
    await submit()
    expect(sheet.emitted('apply')?.at(-1)).toEqual([{ type: 'rent', location_id: MAKEPE }])
  })

  it('shows the live count for the pending filters, and a neutral label when it is unknown', async () => {
    registerEndpoint('/api/listings', (event) => {
      const query = getQuery(event)
      if (query.property_type_id !== APT || query.per_page !== '1' || query.location_id !== MAKEPE) {
        throw createError({ statusCode: 404 })
      }
      return { data: [], meta: { total: 8 } }
    })
    await open()
    expect(button('Voir les résultats')).toBeDefined()
    await press('Apartment')
    await vi.waitFor(() => expect(button('Voir 8 logements')).toBeDefined(), { timeout: 2000 })
  })

  it('words the live count for a sale', async () => {
    registerEndpoint('/api/listings', (event) => {
      const query = getQuery(event)
      if (query.type !== 'sale' || query.per_page !== '1' || query.property_type_id !== APT) {
        throw createError({ statusCode: 404 })
      }
      return { data: [], meta: { total: 3 } }
    })
    await open({ ...base, query: { type: 'sale' } })
    await press('Apartment')
    await vi.waitFor(() => expect(button('Voir 3 biens à vendre')).toBeDefined(), { timeout: 2000 })
  })

  it('keeps the count of the latest selection when an earlier answer arrives last (#53)', async () => {
    let releaseEarlier = () => {}
    const earlierHeld = new Promise<void>((resolve) => {
      releaseEarlier = resolve
    })
    let sent = 0
    let earlierAnswered = false
    registerEndpoint('/api/listings', async (event) => {
      sent++
      if (getQuery(event).min_bedrooms === '1') {
        return { data: [], meta: { total: 8 } }
      }
      await earlierHeld
      earlierAnswered = true
      return { data: [], meta: { total: 28 } }
    })
    await open()
    await press('Apartment')
    // The debounce sends "Apartment" alone; its answer is held back.
    await vi.waitFor(() => expect(sent).toBe(1), { timeout: 2000 })
    await press('1')
    await vi.waitFor(() => expect(button('Voir 8 logements')).toBeDefined(), { timeout: 2000 })

    releaseEarlier()
    await vi.waitFor(() => expect(earlierAnswered).toBe(true))
    await new Promise(resolve => setTimeout(resolve, 50))
    await flushPromises()

    expect(button('Voir 8 logements')).toBeDefined()
  })

  it('stops stating the previous count as soon as the selection changes (#53)', async () => {
    let releaseNarrowed = () => {}
    const narrowedHeld = new Promise<void>((resolve) => {
      releaseNarrowed = resolve
    })
    registerEndpoint('/api/listings', async (event) => {
      if (getQuery(event).min_bedrooms === '1') {
        await narrowedHeld
        return { data: [], meta: { total: 8 } }
      }
      return { data: [], meta: { total: 28 } }
    })
    await open()
    await press('Apartment')
    await vi.waitFor(() => expect(button('Voir 28 logements')).toBeDefined(), { timeout: 2000 })

    // While the new count is on its way, 28 no longer describes the selection.
    await press('1')
    expect(button('Voir 28 logements')).toBeUndefined()
    expect(button('Voir les résultats')).toBeDefined()

    releaseNarrowed()
    await vi.waitFor(() => expect(button('Voir 8 logements')).toBeDefined(), { timeout: 2000 })
  })

  const typeInto = async (label: string, value: string) => {
    const input = dialog()!.querySelector<HTMLInputElement>(`label:has(.visually-hidden) input[placeholder="${label}"]`)!
    input.value = value
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await flushPromises()
  }

  it('accepts any typed price', async () => {
    const sheet = await open()
    expect(dialog()!.querySelector('form')!.hasAttribute('novalidate')).toBe(true)
    await typeInto('Maximum', '42500')
    await submit()
    expect(sheet.emitted('apply')?.at(-1)).toEqual([{ type: 'rent', location_id: MAKEPE, max_price: 42500 }])
  })

  it('ignores a negative price', async () => {
    const sheet = await open()
    await typeInto('Minimum', '-5')
    await submit()
    expect(sheet.emitted('apply')?.at(-1)).toEqual([{ type: 'rent', location_id: MAKEPE }])
  })

  it('offers "Meublé" only when renting', async () => {
    await open({ ...base, query: { type: 'sale' } })
    expect(button('Meublé')).toBeUndefined()
  })

  it('reports a close to its parent', async () => {
    const sheet = await open()
    dialog()!.querySelector<HTMLButtonElement>('[aria-label="Fermer les filtres"]')!.click()
    await flushPromises()
    expect(sheet.emitted('close')).toBeTruthy()
  })
})
