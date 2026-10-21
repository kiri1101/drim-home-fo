import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { $fetch, fetch, setup } from '@nuxt/test-utils/e2e'
import type { AmenityCategory, ListingPage, ListingResponse, LocationNode, MapResponse, PropertyType } from '../../shared/types/api'
import { useProductionEnv } from './production-env'
import { startUpstreamProxy } from './upstream-proxy'

/*
 * The server routes against the live Laravel, seen through a proxy that
 * records what the Nuxt server sends and can make a path fail. Expected
 * values come from Laravel itself, never from seeded numbers.
 */
const LARAVEL = process.env.NUXT_API_BASE ?? 'http://drim-home.test'
const MEDIA_ORIGIN = new URL(process.env.NUXT_MEDIA_ORIGIN ?? 'https://drim-home.test').origin
const upstream = await startUpstreamProxy(LARAVEL)
// Read when the built server starts, so set before setup() spawns it.
process.env.NUXT_API_BASE = upstream.url
// Above a cold backend's first uncached map build (over 1.5 s right after a
// restart, as in CI), below production's 8 s; only the "hang" case waits it out (#50).
process.env.NUXT_API_TIMEOUT_MS = '5000'
// A fixed port, because the site origin a production build must be told names it.
const PORT = 3125
useProductionEnv(PORT)

/** What Laravel answers when asked directly. */
async function direct<T>(path: string): Promise<T> {
  const response = await globalThis.fetch(`${LARAVEL}/api/v1${path}`, { headers: { Accept: 'application/json' } })
  return await response.json() as T
}

const DEVICE = /__Host-drym_did=([0-9a-f-]{36})/

describe('server routes, on the live Laravel', async () => {
  await setup({ rootDir: fileURLToPath(new URL('../..', import.meta.url)), server: true, port: PORT })
  afterEach(() => upstream.reset())
  afterAll(() => upstream.close())

  it('renders the document in French', async () => {
    const html = await $fetch<string>('/')
    // Nuxt may emit a double space before the attribute, so match on whitespace.
    expect(html).toMatch(/<html\s+lang="fr"/)
  })

  it('serves the rent and the sale feed exactly as Laravel does', async () => {
    for (const type of ['rent', 'sale'] as const) {
      const page = await $fetch<ListingPage>('/api/listings', { query: { type, per_page: '24' } })
      const expected = await direct<ListingPage>(`/listings?per_page=24&type=${type}`)
      expect(page.meta.total).toBe(expected.meta.total)
      expect(page.data.map(listing => listing.id)).toEqual(expected.data.map(listing => listing.id))
      expect(page.data.every(listing => listing.type === type)).toBe(true)
    }
  })

  it('sends Laravel the canonical query, whatever order the page wrote it in', async () => {
    await $fetch('/api/listings', { query: { type: 'rent', per_page: '24', min_bedrooms: '2' } })
    expect(upstream.seen('/api/v1/listings').at(-1)!.url).toBe('/api/v1/listings?min_bedrooms=2&per_page=24&type=rent')
  })

  it('treats a malformed query as the default search rather than failing', async () => {
    const page = await $fetch<ListingPage>('/api/listings', { query: { type: 'foo', min_bedrooms: '-1', page: 'abc', amenity_ids: 'nope', per_page: '24' } })
    expect(page.meta.total).toBe((await direct<ListingPage>('/listings?per_page=24&type=rent')).meta.total)
  })

  it('serves a listing, with its photos on Laravel\'s storage, the origin the CSP allows', async () => {
    const first = (await direct<ListingPage>('/listings?per_page=1&type=rent')).data[0]!
    const { data } = await $fetch<ListingResponse>(`/api/listings/${first.id}`)
    const urls = data.property.media.flatMap(media => Array.isArray(media.variants) ? [] : Object.values(media.variants))
    expect(data.id).toBe(first.id)
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.every(url => new URL(url).origin === MEDIA_ORIGIN)).toBe(true)
  })

  it('answers an unknown listing with Laravel\'s 404, and a malformed id without asking Laravel', async () => {
    expect((await fetch('/api/listings/00000000-0000-4000-8000-000000000000')).status).toBe(404)
    expect((await fetch('/api/listings/not-a-uuid')).status).toBe(404)
    expect(upstream.seen('/api/v1/listings/not-a-uuid')).toEqual([])
  })

  it('serves map pins and the reference data as Laravel does', async () => {
    const map = await $fetch<MapResponse>('/api/listings/map', { query: { type: 'rent' } })
    expect(map.data.length).toBe((await direct<MapResponse>('/listings/map?type=rent')).data.length)
    expect((await $fetch<{ data: LocationNode[] }>('/api/locations/tree')).data).toEqual((await direct<{ data: LocationNode[] }>('/locations/tree')).data)
    expect((await $fetch<{ data: PropertyType[] }>('/api/property-types')).data).toEqual((await direct<{ data: PropertyType[] }>('/property-types')).data)
    expect((await $fetch<{ data: AmenityCategory[] }>('/api/amenities')).data).toEqual((await direct<{ data: AmenityCategory[] }>('/amenities')).data)
  })

  it('keeps reference data for ten minutes instead of asking Laravel each time', async () => {
    await $fetch('/api/property-types')
    upstream.reset()
    await $fetch('/api/property-types')
    await $fetch('/api/property-types')
    expect(upstream.seen('/api/v1/property-types')).toEqual([])
  })

  it('keeps one entry per reference route, whatever query string it is sent', async () => {
    // A key per URL would let anyone skip the cache and grow server memory with ?x=1, ?x=2, …
    for (const route of ['/api/property-types', '/api/amenities', '/api/locations/tree']) {
      await $fetch(route)
    }
    upstream.reset()
    for (const route of ['/api/property-types', '/api/amenities', '/api/locations/tree']) {
      await $fetch(`${route}?bust=1`)
      await $fetch(`${route}?bust=2&other=x`)
    }
    expect(upstream.seen('/api/v1/property-types')).toEqual([])
    expect(upstream.seen('/api/v1/amenities')).toEqual([])
    expect(upstream.seen('/api/v1/locations/tree')).toEqual([])
  })

  it('gives a first-time visitor a device cookie, and forwards the visitor, not itself', async () => {
    const response = await fetch('/api/listings?type=rent&per_page=1', { headers: { 'user-agent': 'DrymTest/1.0', 'accept-language': 'fr-CM' } })
    const cookie = response.headers.get('set-cookie') ?? ''
    const id = DEVICE.exec(cookie)?.[1]
    for (const attribute of ['Max-Age=31536000', 'Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax']) {
      expect(cookie).toContain(attribute)
    }
    expect(cookie).not.toMatch(/domain=/i)
    const sent = upstream.seen('/api/v1/listings').at(-1)!.headers
    expect(sent['x-device-id']).toBe(id)
    expect(sent['user-agent']).toBe('DrymTest/1.0')
    expect(sent['accept-language']).toBe('fr-CM')
    expect(sent['x-forwarded-for']).toMatch(/^(127\.0\.0\.1|::1)$/)
  })

  it('keeps the device id a visitor already has', async () => {
    const id = crypto.randomUUID()
    const response = await fetch('/api/listings?type=rent&per_page=1', { headers: { cookie: `__Host-drym_did=${id}` } })
    expect(response.headers.get('set-cookie')).toBeNull()
    expect(upstream.seen('/api/v1/listings').at(-1)!.headers['x-device-id']).toBe(id)
  })

  it('replaces a device id it did not issue', async () => {
    const response = await fetch('/api/listings?type=rent&per_page=1', { headers: { cookie: '__Host-drym_did=forged-value' } })
    const issued = DEVICE.exec(response.headers.get('set-cookie') ?? '')?.[1]
    expect(issued).toMatch(/^[0-9a-f-]{36}$/)
    expect(upstream.seen('/api/v1/listings').at(-1)!.headers['x-device-id']).toBe(issued)
  })

  it('never believes a visitor header a visitor sends', async () => {
    await fetch('/api/listings?type=rent&per_page=1', {
      headers: {
        'x-drym-visitor': JSON.stringify({ ip: '198.51.100.66', deviceId: crypto.randomUUID(), userAgent: 'x', acceptLanguage: 'x' }),
        'x-drym-visitor-key': crypto.randomUUID(),
      },
    })
    expect(upstream.seen('/api/v1/listings').at(-1)!.headers['x-forwarded-for']).not.toBe('198.51.100.66')
  })

  it('carries the visitor into the calls of a page rendered on the server (#28 item 7)', async () => {
    const response = await fetch('/recherche?type=rent')
    const issued = DEVICE.exec(response.headers.get('set-cookie') ?? '')?.[1]
    const sent = upstream.seen('/api/v1/listings').at(-1)!.headers
    expect(issued).toBeDefined()
    expect(sent['x-device-id']).toBe(issued)
    expect(sent['x-forwarded-for']).toMatch(/^(127\.0\.0\.1|::1)$/)
  })

  it('answers 502 when Laravel fails, whatever its error page looks like', async () => {
    for (const failure of ['error-500', 'html-500'] as const) {
      upstream.fail('/api/v1/listings', failure)
      expect((await fetch('/api/listings?type=rent')).status).toBe(502)
    }
  })

  it('answers 503 when Laravel cannot be reached, and 504 when it is too slow', async () => {
    upstream.fail('/api/v1/listings', 'reset')
    expect((await fetch('/api/listings?type=rent')).status).toBe(503)
    upstream.fail('/api/v1/listings', 'hang')
    expect((await fetch('/api/listings?type=rent')).status).toBe(504)
  })

  it('passes a rate limit through with Laravel\'s Retry-After', async () => {
    upstream.fail('/api/v1/listings', 'throttled')
    const response = await fetch('/api/listings?type=rent')
    expect(response.status).toBe(429)
    expect(response.headers.get('retry-after')).toBe('17')
    expect((await response.json()).data).toEqual({ message: 'Too Many Attempts.', retry_after: '17' })
  })

  it('answers a failed search page 503 with Retry-After: 30, so crawlers never index it (#28 item 1)', async () => {
    upstream.fail('/api/v1/listings', 'error-500')
    const response = await fetch('/recherche?type=rent')
    expect(response.status).toBe(503)
    expect(response.headers.get('retry-after')).toBe('30')
    expect(await response.text()).toContain('Les annonces n’ont pas pu être chargées.')
  })

  it('answers a throttled search page 429 with Laravel\'s Retry-After, and says when to retry', async () => {
    upstream.fail('/api/v1/listings', 'throttled')
    const response = await fetch('/recherche?type=rent')
    expect(response.status).toBe(429)
    expect(response.headers.get('retry-after')).toBe('17')
    expect(await response.text()).toContain('Réessayez dans 17 secondes.')
  })

  it('waits 60 seconds when a rate limit names no Retry-After', async () => {
    upstream.fail('/api/v1/listings', 'throttled-bare')
    const response = await fetch('/recherche?type=rent')
    expect(response.status).toBe(429)
    expect(response.headers.get('retry-after')).toBe('60')
  })

  it('sends a page past the last one to the last page (#28 item 3)', async () => {
    const last = (await direct<ListingPage>('/listings?per_page=24&type=rent')).meta.last_page
    const response = await fetch('/recherche?type=rent&page=9999', { redirect: 'manual' })
    const location = new URL(response.headers.get('location') ?? '', 'http://localhost')
    expect(response.status).toBe(302)
    expect(location.pathname).toBe('/recherche')
    expect(location.searchParams.get('page')).toBe(String(last))
    expect(location.searchParams.get('type')).toBe('rent')
  })
})
