import { defineComponent, h, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import NeighbourhoodPicker from '~/components/NeighbourhoodPicker.vue'
import type { LocationNode } from '#shared/types/api'
import { field, hasField } from './forms'

const place = (id: string, name: string, aliases: string[] = []): LocationNode => ({ id, name, aliases, type: 'neighborhood', lat: null, lng: null, listing_count: 0 })
const NEIGHBOURHOODS = [place('2', 'Ndokoti', ['Ndokotti']), place('1', 'Ndogbong', ['Ndobong']), place('3', 'Akwa')]

async function picker(zones: string[] = [], proposals: string[] = []) {
  const chosen = ref({ zones, proposals })
  const page = await mountSuspended(defineComponent(() => () => h(NeighbourhoodPicker, {
    'neighbourhoods': NEIGHBOURHOODS,
    'modelValue': chosen.value,
    'onUpdate:modelValue': (value: typeof chosen.value) => { chosen.value = value },
  })), { attachTo: document.body })
  return { page, chosen }
}

const offered = () => [...document.querySelectorAll('.picker__option')].map(option => option.textContent?.trim())
const press = (page: Awaited<ReturnType<typeof picker>>['page'], name: string) =>
  page.findAll('button').find(button => (button.attributes('aria-label') ?? button.text()) === name)!.trigger('click')

async function propose(page: Awaited<ReturnType<typeof picker>>['page'], name: string): Promise<void> {
  await field(page, 'Nom de votre quartier').setValue(name)
  await press(page, 'Ajouter')
}

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('NeighbourhoodPicker', () => {
  it('offers a neighbourhood under its other spelling, says so, and keeps its reference', async () => {
    const { page, chosen } = await picker()
    await field(page, 'Vos quartiers').setValue('ndobong')
    await vi.waitFor(() => expect(offered()).toEqual(['Ndogbongaussi écrit « Ndobong »']))
    document.querySelector<HTMLElement>('.picker__option')!.click()

    await vi.waitFor(() => expect(chosen.value).toEqual({ zones: ['1'], proposals: [] }))
  })

  it('offers matches in alphabetical order, without those already chosen', async () => {
    const { page } = await picker(['3'])
    await field(page, 'Vos quartiers').setValue('ndo')
    await vi.waitFor(() => expect(offered()).toEqual(['Ndogbongaussi écrit « Ndobong »', 'Ndokotiaussi écrit « Ndokotti »']))
    await field(page, 'Vos quartiers').setValue('ak')
    await vi.waitFor(() => expect(offered()).toEqual([]))
    expect(document.body.textContent).toContain('Aucun quartier trouvé')
  })

  it('takes a chosen neighbourhood back out', async () => {
    const { page, chosen } = await picker(['1', '3'])
    await press(page, 'Retirer Ndogbong')

    expect(chosen.value).toEqual({ zones: ['3'], proposals: [] })
  })

  it('never sends the whole form when Enter is pressed while picking', async () => {
    const { page } = await picker()
    const event = new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true, cancelable: true })
    field(page, 'Vos quartiers').element.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
  })

  it('takes a name that is not in the list, once, and up to five', async () => {
    const { page, chosen } = await picker()
    expect(hasField(page, 'Nom de votre quartier')).toBe(false)
    await press(page, 'Mon quartier n’est pas dans la liste')
    await propose(page, '  Cité des Palmiers ')
    await propose(page, 'cite des palmiers')
    await propose(page, '   ')
    expect(chosen.value).toEqual({ zones: [], proposals: ['Cité des Palmiers'] })
    for (const name of ['Un', 'Deux', 'Trois', 'Quatre']) {
      await propose(page, name)
    }

    expect(chosen.value.proposals).toEqual(['Cité des Palmiers', 'Un', 'Deux', 'Trois', 'Quatre'])
    expect(hasField(page, 'Nom de votre quartier')).toBe(false)
    await press(page, 'Retirer Deux')
    expect(chosen.value.proposals).toEqual(['Cité des Palmiers', 'Un', 'Trois', 'Quatre'])
    expect(hasField(page, 'Nom de votre quartier')).toBe(true)
  })
})
