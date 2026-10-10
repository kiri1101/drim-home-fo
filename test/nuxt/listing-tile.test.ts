import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ListingTile from '~/components/ListingTile.vue'
import PhotoFrame from '~/components/PhotoFrame.vue'
import { useHoveredListing } from '~/composables/useHoveredListing'
import { makeListing, makeMedia } from './factories'

describe('PhotoFrame', () => {
  it('offers webp with a jpeg fallback, sized by width', async () => {
    const frame = await mountSuspended(PhotoFrame, { props: { media: makeMedia(), sizes: '50vw' } })
    expect(frame.find('source').attributes('type')).toBe('image/webp')
    expect(frame.find('source').attributes('srcset')).toMatch(/400\.webp 400w, .*800\.webp 800w/)
    expect(frame.find('img').attributes('alt')).toBe('Séjour')
    expect(frame.find('img').attributes('width')).toBe('1600')
    expect(frame.find('img').attributes('srcset')).toMatch(/400\.jpg 400w, .*800\.jpg 800w/)
    expect(frame.find('img').attributes('src')).toMatch(/800\.jpg$/)
    expect(frame.find('source').attributes('sizes')).toBe('50vw')
    expect(frame.find('img').attributes('sizes')).toBe('50vw')
  })

  it('shows the paper placeholder, never a broken image, when there is nothing to serve', async () => {
    for (const media of [makeMedia({ variants: [] }), makeMedia({ type: 'video', variants: [] }), null]) {
      const frame = await mountSuspended(PhotoFrame, { props: { media, sizes: '50vw' } })
      expect(frame.find('img').exists()).toBe(false)
      expect(frame.classes()).toContain('photo')
    }
  })

  it('reserves the photo’s own ratio before it loads', async () => {
    const frame = await mountSuspended(PhotoFrame, { props: { media: makeMedia({ width: 1200, height: 1600 }), sizes: '50vw' } })
    expect(frame.attributes('style')).toContain('aspect-ratio: 1200 / 1600')
  })
})

describe('ListingTile', () => {
  it('prices rent per month and sale outright', async () => {
    const rent = await mountSuspended(ListingTile, { props: { listing: makeListing() } })
    expect(rent.find('.tile__price').text()).toMatch(/^120\s000 FCFA\/mois$/)
    const sale = await mountSuspended(ListingTile, { props: { listing: makeListing({ type: 'sale', price: '45000000.00' }) } })
    expect(sale.find('.tile__price').text()).toMatch(/^45\s000\s000 FCFA$/)
    expect(sale.text()).not.toContain('mois')
  })

  it('shows trust rounded, and nothing at all for an agent without a score', async () => {
    expect((await mountSuspended(ListingTile, { props: { listing: makeListing() } })).find('.score').text()).toBe('Confiance 61')
    for (const trust of [null, 'absent'] as const) {
      const tile = await mountSuspended(ListingTile, { props: { listing: makeListing({ trust }) } })
      expect(tile.find('.score').exists()).toBe(false)
      expect(tile.text()).not.toMatch(/Confiance|NaN/)
    }
  })

  it('climbs the ladder with the photo count', async () => {
    expect((await mountSuspended(ListingTile, { props: { listing: makeListing({ mediaCount: 4 }) } })).find('.tile').classes()).toContain('tile--standard')
    expect((await mountSuspended(ListingTile, { props: { listing: makeListing({ mediaCount: 7 }) } })).find('.tile').classes()).toContain('tile--tall')
    const strip = await mountSuspended(ListingTile, { props: { listing: makeListing({ mediaCount: 12 }) } })
    expect(strip.find('.tile').classes()).toContain('tile--strip')
    expect(strip.find('.strip__more').text()).toBe('+9')
    expect(strip.find('.photo__count').text()).toBe('12 photos')
  })

  it('links to the listing, and keeps the save control outside that link', async () => {
    const tile = await mountSuspended(ListingTile, { props: { listing: makeListing() } })
    expect(tile.find('a.tile').attributes('href')).toBe('/annonce/fb81b561-9bf6-5fb0-bb0a-4b907608cc68')
    expect(tile.find('a.tile a').exists()).toBe(false)
    expect(tile.find('a.tile__save').attributes('aria-label')).toBe('Enregistrer cette annonce')
  })

  it('tells the map which listing is hovered', async () => {
    const tile = await mountSuspended(ListingTile, { props: { listing: makeListing() } })
    await tile.trigger('mouseenter')
    expect(useHoveredListing().value).toBe('fb81b561-9bf6-5fb0-bb0a-4b907608cc68')
    await tile.trigger('mouseleave')
    expect(useHoveredListing().value).toBeNull()
  })

  it('does not blank another tile’s highlight on a fast move, and follows keyboard focus', async () => {
    const tile = await mountSuspended(ListingTile, { props: { listing: makeListing() } })
    const hovered = useHoveredListing()
    await tile.trigger('mouseenter')
    expect(hovered.value).toBe('fb81b561-9bf6-5fb0-bb0a-4b907608cc68')
    hovered.value = 'another-listing'
    await tile.trigger('mouseleave')
    expect(hovered.value).toBe('another-listing')
    hovered.value = null
    await tile.find('a.tile').trigger('focus')
    expect(hovered.value).toBe('fb81b561-9bf6-5fb0-bb0a-4b907608cc68')
    await tile.find('a.tile').trigger('blur')
    expect(hovered.value).toBeNull()
  })
})
