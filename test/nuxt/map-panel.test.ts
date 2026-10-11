import { describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import MapPanel from '~/components/MapPanel.vue'
import { useHoveredListing } from '~/composables/useHoveredListing'
import type { MapPin } from '#shared/types/api'

const created: HTMLElement[] = []
let failConstruction = false

vi.mock('maplibre-gl', () => {
  class FakeMap {
    private handlers = new Map<string, Array<() => void>>()
    constructor() {
      if (failConstruction) {
        throw new Error('WebGL unavailable')
      }
      queueMicrotask(() => this.handlers.get('load')?.forEach(handler => handler()))
    }

    on(event: string, handler: () => void) {
      this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler])
      return this
    }

    getBounds() {
      return { contains: () => true }
    }

    isStyleLoaded() {
      return true
    }

    resize() {}
    remove() {}
  }
  class FakeMarker {
    private element: HTMLElement
    constructor(options: { element: HTMLElement }) {
      this.element = options.element
      created.push(options.element)
    }

    setLngLat() {
      return this
    }

    addTo() {
      return this
    }

    remove() {}
    getElement() {
      return this.element
    }
  }
  return { Map: FakeMap, Marker: FakeMarker }
})

const pin = (id: string, price: string): MapPin => ({
  id, lat: '4.05', lng: '9.70', price, currency: 'XAF', type: 'rent', title: 't', bedrooms: 1, is_furnished: false, property_type: 'Apartment', price_label: 'x', image: null,
})

describe('MapPanel', () => {
  it('draws one French-priced pin per listing in view', async () => {
    created.length = 0
    failConstruction = false
    await mountSuspended(MapPanel, { props: { pins: [pin('a', '120000.00'), pin('b', '18500000.00')], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(created.map(element => element.textContent)).toEqual(['120k', '18,5M']))
  })

  it('highlights the pin of the hovered tile', async () => {
    created.length = 0
    failConstruction = false
    await mountSuspended(MapPanel, { props: { pins: [pin('a', '120000.00')], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(created).toHaveLength(1))
    useHoveredListing().value = 'a'
    await vi.waitFor(() => expect(created[0]?.classList.contains('pin--hot')).toBe(true))
  })

  it('says so, and leaves the list alone, when the map cannot start', async () => {
    failConstruction = true
    const panel = await mountSuspended(MapPanel, { props: { pins: [], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(panel.find('.mappanel__error').text()).toBe('La carte n’a pas pu se charger. La liste reste à jour.'))
  })
})
