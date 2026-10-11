import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import EmptyState from '~/components/EmptyState.vue'

const props = {
  type: 'rent' as const,
  description: 'Vous cherchez : 2 chambres · meublé · Bonapriso · moins de 60\u202F000 FCFA par mois. Aucune annonce ne réunit ces quatre critères aujourd’hui.',
  relaxations: [{ label: 'Jusqu’à 90\u202F000 FCFA', count: 9, to: '/recherche?max_price=90000' }],
  neighbours: [{ label: 'Bonanjo', count: 6, to: '/recherche?location_id=b' }, { label: 'Akwa', count: 7, to: '/recherche?location_id=a' }],
  alertTo: '/connexion',
}

describe('EmptyState', () => {
  it('always offers a way forward, with the count each one gives', async () => {
    const empty = await mountSuspended(EmptyState, { props })
    expect(empty.find('h2').text()).toBe('Aucun logement ne correspond')
    const links = empty.findAll('a').map(link => link.text())
    expect(links).toEqual(['Jusqu’à 90\u202F000 FCFA · 9 logements', 'Bonanjo · 6', 'Akwa · 7', 'Créer une alerte'])
  })

  it('drops a group with nothing to offer instead of showing an empty heading', async () => {
    const empty = await mountSuspended(EmptyState, { props: { ...props, relaxations: [], neighbours: [] } })
    expect(empty.text()).not.toContain('Retirez un critère')
    expect(empty.text()).not.toContain('quartier voisin')
  })

  it('speaks of biens when the search is a sale', async () => {
    const empty = await mountSuspended(EmptyState, { props: { ...props, type: 'sale' } })
    expect(empty.find('h2').text()).toBe('Aucun bien ne correspond')
  })
})
