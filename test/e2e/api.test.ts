import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { $fetch, fetch, setup } from '@nuxt/test-utils/e2e'
import type { AmenityCategory, ListingPage, ListingResponse, LocationNode, MapResponse, PropertyType } from '../../shared/types/api'

const fixture = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../../fixtures/${path}`, import.meta.url), 'utf8')) as T
const firstRent = fixture<ListingPage>('listings/index/rent.p1.json').data[0]!

describe('server routes', async () => {
  await setup({ rootDir: fileURLToPath(new URL('../..', import.meta.url)), server: true })

  it('renders the document in French', async () => {
    const html = await $fetch<string>('/')
    // Nuxt may emit a double space before the attribute, so match on whitespace.
    expect(html).toMatch(/<html\s+lang="fr"/)
  })

  it('serves the rent feed and honours its parameters', async () => {
    const page = await $fetch<ListingPage>('/api/listings', { query: { type: 'rent', per_page: '24' } })
    expect(page.meta.total).toBe(4285)
    expect(page.data).toHaveLength(24)
    expect(page.data.every(listing => listing.type === 'rent')).toBe(true)
  })

  it('serves the sale feed', async () => {
    const page = await $fetch<ListingPage>('/api/listings', { query: { type: 'sale', per_page: '24' } })
    expect(page.meta.total).toBe(715)
    expect(page.data.every(listing => listing.type === 'sale')).toBe(true)
  })

  it('treats a malformed query as the default search rather than failing', async () => {
    const page = await $fetch<ListingPage>('/api/listings', { query: { type: 'foo', min_bedrooms: '-1', page: 'abc', amenity_ids: 'nope', per_page: '24' } })
    expect(page.meta.total).toBe(4285)
  })

  it('answers an uncaptured search with a 404 the page can recognise', async () => {
    const response = await fetch('/api/listings?type=rent&min_bedrooms=7&per_page=24')
    expect(response.status).toBe(404)
    expect((await response.json()).data).toMatchObject({ reason: 'fixture-not-captured' })
  })

  it('serves a captured listing with its media pointed at the placeholder route', async () => {
    const { data } = await $fetch<ListingResponse>(`/api/listings/${firstRent.id}`)
    expect(data.id).toBe(firstRent.id)
    const urls = data.property.media.flatMap(media => Array.isArray(media.variants) ? [] : Object.values(media.variants))
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.every(url => url.startsWith('/fixture-media/m/'))).toBe(true)
  })

  it('answers an unknown or malformed listing id with a 404', async () => {
    expect((await fetch('/api/listings/00000000-0000-4000-8000-000000000000')).status).toBe(404)
    expect((await fetch('/api/listings/not-a-uuid')).status).toBe(404)
  })

  it('serves map pins and the reference data', async () => {
    const map = await $fetch<MapResponse>('/api/listings/map', { query: { type: 'rent' } })
    expect(map.data.length).toBeGreaterThan(0)
    expect(map.data.length).toBeLessThanOrEqual(500)
    expect((await $fetch<{ data: LocationNode[] }>('/api/locations/tree')).data[0]!.name).toBe('Cameroon')
    expect((await $fetch<{ data: PropertyType[] }>('/api/property-types')).data).toHaveLength(7)
    expect((await $fetch<{ data: AmenityCategory[] }>('/api/amenities')).data.length).toBeGreaterThan(0)
  })

  it('serves placeholder bytes for seeded photos', async () => {
    const response = await fetch(`/fixture-media/m/${firstRent.property.media[0]!.id}/400.webp`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('image/svg+xml')
  })
})
