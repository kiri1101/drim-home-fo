import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import MapPanel from '~/components/MapPanel.vue'
import { useHoveredListing } from '~/composables/useHoveredListing'
import type { MapPin } from '#shared/types/api'

const created: HTMLElement[] = []
const removed: HTMLElement[] = []
let failConstruction = false
let autoLoad = true
let inView: (lngLat: [number, number]) => boolean = () => true
let lastMap: { handlers: Map<string, Array<() => void>> } | null = null
let mapsBuilt = 0
let workerCalls: Array<{ url: unknown, mapsBuiltBefore: number }> = []
let jumps: Array<{ center: [number, number], zoom: number }> = []

/** Fires every handler registered for the event on the most recent map. */
function emit(event: string): void {
  lastMap?.handlers.get(event)?.forEach(handler => handler())
}

vi.mock('maplibre-gl', () => {
  class FakeMap {
    handlers = new Map<string, Array<() => void>>()
    constructor() {
      if (failConstruction) {
        throw new Error('WebGL unavailable')
      }
      lastMap = this
      mapsBuilt++
      if (autoLoad) {
        queueMicrotask(() => emit('load'))
      }
    }

    on(event: string, handler: () => void) {
      this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler])
      return this
    }

    getBounds() {
      return { contains: (lngLat: [number, number]) => inView(lngLat) }
    }

    resize() {}
    jumpTo(options: { center: [number, number], zoom: number }) {
      jumps.push(options)
    }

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

    remove() {
      removed.push(this.element)
    }

    getElement() {
      return this.element
    }
  }
  return {
    Map: FakeMap,
    Marker: FakeMarker,
    setWorkerUrl: (url: unknown) => {
      workerCalls.push({ url, mapsBuiltBefore: mapsBuilt })
    },
  }
})

const pin = (id: string, price: string): MapPin => ({
  id, lat: '4.05', lng: '9.70', price, currency: 'XAF', type: 'rent', title: 't', bedrooms: 1, is_furnished: false, property_type: 'Apartment', price_label: 'x', image: null,
})

beforeEach(() => {
  created.length = 0
  removed.length = 0
  failConstruction = false
  autoLoad = true
  inView = () => true
  lastMap = null
  mapsBuilt = 0
  workerCalls = []
  jumps = []
  useHoveredListing().value = null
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

  it('re-renders on move and removes the pins that left the view', async () => {
    const a = { ...pin('a', '120000.00'), lng: '9.70' }
    const b = { ...pin('b', '18500000.00'), lng: '9.90' }
    await mountSuspended(MapPanel, { props: { pins: [a, b], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(created).toHaveLength(2))
    inView = lngLat => lngLat[0] === 9.7
    emit('moveend')
    expect(removed).toEqual([created[1]])
  })

  it('replaces the markers when the pins change', async () => {
    const wrapper = await mountSuspended(MapPanel, { props: { pins: [pin('a', '120000.00')], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(created).toHaveLength(1))
    await wrapper.setProps({ pins: [pin('c', '95000.00')] })
    expect(removed).toEqual([created[0]])
    expect(created).toHaveLength(2)
    expect(created[1]?.textContent).toBe('95k')
  })

  it('highlights a pin created after the hover started', async () => {
    autoLoad = false
    useHoveredListing().value = 'a'
    await mountSuspended(MapPanel, { props: { pins: [pin('a', '120000.00')], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(lastMap).not.toBeNull())
    emit('load')
    expect(created[0]?.classList.contains('pin--hot')).toBe(true)
  })

  it('labels the pin and selects its listing on click', async () => {
    const wrapper = await mountSuspended(MapPanel, { props: { pins: [pin('a', '120000.00')], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(created).toHaveLength(1))
    const element = created[0]
    expect(element?.tagName).toBe('BUTTON')
    expect(element?.getAttribute('aria-label')).toMatch(/^120\s000 FCFA\/mois, voir l’annonce$/)
    element?.click()
    expect(wrapper.emitted('select')).toEqual([['a']])
  })

  it('treats an error before load as a failed map, and one after as a blip', async () => {
    autoLoad = false
    const failing = await mountSuspended(MapPanel, { props: { pins: [], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(lastMap).not.toBeNull())
    emit('error')
    await vi.waitFor(() => expect(failing.find('.mappanel__error').exists()).toBe(true))

    lastMap = null
    const healthy = await mountSuspended(MapPanel, { props: { pins: [], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(lastMap).not.toBeNull())
    emit('load')
    emit('error')
    await healthy.vm.$nextTick()
    expect(healthy.find('.mappanel__error').exists()).toBe(false)
  })

  it('hands MapLibre its worker once, before the map exists', async () => {
    await mountSuspended(MapPanel, { props: { pins: [], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(lastMap).not.toBeNull())
    expect(workerCalls).toHaveLength(1)
    expect(typeof workerCalls[0]?.url).toBe('string')
    expect(workerCalls[0]?.url).not.toBe('')
    expect(workerCalls[0]?.mapsBuiltBefore).toBe(0)
  })

  it('moves to a new place', async () => {
    const wrapper = await mountSuspended(MapPanel, { props: { pins: [], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(lastMap).not.toBeNull())
    await wrapper.setProps({ center: [9.74, 4.07], zoom: 14 })
    expect(jumps).toEqual([{ center: [9.74, 4.07], zoom: 14 }])
  })

  it('stays put when the place is the same by value', async () => {
    const wrapper = await mountSuspended(MapPanel, { props: { pins: [], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(lastMap).not.toBeNull())
    await wrapper.setProps({ center: [9.7, 4.05] })
    expect(jumps).toEqual([])
  })

  it('says the pins could not be placed, unless the map itself failed', async () => {
    const panel = await mountSuspended(MapPanel, { props: { pins: [], center: [9.7, 4.05], zoom: 12, pinsUnavailable: true } })
    await vi.waitFor(() => expect(lastMap).not.toBeNull())
    expect(panel.find('.mappanel__error').text()).toBe('Les annonces n’ont pas pu être placées sur la carte.')

    failConstruction = true
    const broken = await mountSuspended(MapPanel, { props: { pins: [], center: [9.7, 4.05], zoom: 12, pinsUnavailable: true } })
    await vi.waitFor(() => expect(broken.find('.mappanel__error').text()).toBe('La carte n’a pas pu se charger. La liste reste à jour.'))
  })
})
