import { existsSync, readFileSync } from 'node:fs'
import { expect, test as base, type Page } from '@playwright/test'
import type { AmenityCategory, Listing, ListingPage, ListingResponse, LocationNode, MapResponse, PropertyType } from '../../shared/types/api'
import { neighbourhoods, toRouteQuery, type SearchQuery } from '../../shared/utils/search-query'

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../../fixtures/${path}`, import.meta.url), 'utf8')) as T

const tree = read<{ data: LocationNode[] }>('locations-tree.json').data
const propertyTypes = read<{ data: PropertyType[] }>('property-types.json').data
export const firstRentListing = read<ListingPage>('listings/index/rent.p1.json').data[0]
export const firstRentListingOnPage2 = read<ListingPage>('listings/index/rent.p2.json').data[0]
export const firstSaleListing = read<ListingPage>('listings/index/sale.p1.json').data[0]
export const amenityId = read<{ data: AmenityCategory[] }>('amenities.json').data[0]?.amenities[0]?.id ?? ''

/** A pin of the rent map that is not on the first page of the rent feed: it can only come from the map endpoint. */
export const pinOnlyId = ((): string => {
  const onFirstPage = new Set(read<ListingPage>('listings/index/rent.p1.json').data.map(listing => listing.id))
  const id = read<MapResponse>('listings/map/rent.json').data.find(pin => !onFirstPage.has(pin.id))?.id
  if (id === undefined) {
    throw new Error('Every rent pin is also on the first page')
  }
  return id
})()

/** Resolves once the page has hydrated, so a client-side behaviour can be asserted. */
export async function hydrated(page: Page): Promise<void> {
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating?: boolean } }).useNuxtApp?.().isHydrating === false)
}

/** Picks an option in one of the app's selects, which are listboxes (PrimeVue's Select), not native selects. */
export async function choose(page: Page, field: string, option: string | RegExp): Promise<void> {
  await page.getByRole('combobox', { name: field, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

export function locationId(name: string): string {
  const hood = neighbourhoods(tree).find(node => node.name === name)
  if (!hood) {
    throw new Error(`No neighbourhood ${name}`)
  }
  return hood.id
}

export function typeId(name: string): string {
  const type = propertyTypes.find(item => item.name === name)
  if (!type) {
    throw new Error(`No property type ${name}`)
  }
  return type.id
}

export function searchPath(query: SearchQuery): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(toRouteQuery(query))) {
    for (const item of Array.isArray(value) ? value : [value]) {
      params.append(key, item)
    }
  }
  return `/recherche?${params.toString()}`
}

export const EMPTY_SEARCH: SearchQuery = {
  type: 'rent', location_id: locationId('Bonapriso'), min_bedrooms: 2, max_bedrooms: 2, is_furnished: true, max_price: 60000,
}

/**
 * A local stub style: one shape on a plain ground, so no test depends on the
 * real tile server. It does not guard the worker: every map starts its worker
 * whatever its style, so the worker tests in `search.spec.ts` do that.
 */
const MAP_STYLE_STUB = {
  version: 8,
  sources: {
    ground: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[9.5, 3.9], [9.9, 3.9], [9.9, 4.2], [9.5, 4.2], [9.5, 3.9]]] } } },
  },
  layers: [
    { id: 'paper', type: 'background', paint: { 'background-color': '#F2EDE5' } },
    { id: 'ground', type: 'fill', source: 'ground', paint: { 'fill-color': '#E9E2D6' } },
  ],
}

/** The map style the build was configured with: the same default as `nuxt.config.ts`. */
export const MAP_STYLE_URL = process.env.NUXT_PUBLIC_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/positron'
export const MAP_ORIGIN = new URL(MAP_STYLE_URL).origin

/**
 * Every browser test runs on this `test`, so none depends on anyone remembering
 * to stub the map. What it guarantees, and no more:
 *
 * - the style is answered locally, by a stub;
 * - every other request to the map origin (a tile, a sprite, a glyph) is refused,
 *   so no test can reach the real server;
 * - a request to the map origin made while the test runs also fails it.
 *
 * It does not wait for the page to settle: a request made after the test body
 * ended is refused but not counted. A test that needs another answer adds its
 * own `page.route`, which Playwright serves before these earlier ones, so that
 * request is not counted either. `REVIEW_SCREENS=1` bypasses all of this and
 * loads the real style.
 */
export const test = base.extend<{ mapRequests: string[] }>({
  /** The URLs the refused map-origin requests asked for; a test may read and clear it. */
  mapRequests: async ({}, use) => {
    await use([])
  },
  page: async ({ page, mapRequests }, use) => {
    if (process.env.REVIEW_SCREENS === '1') {
      await use(page)
      return
    }
    await page.route(`${MAP_ORIGIN}/**`, async (route) => {
      mapRequests.push(route.request().url())
      await route.abort()
    })
    await page.route(MAP_STYLE_URL, route => route.fulfill({ json: MAP_STYLE_STUB }))
    await use(page)
    expect(mapRequests, `The test reached the map server (${MAP_STYLE_URL}); it must stay on the local stub`).toEqual([])
  },
})

export { expect }

/** Pushes a route through the app's own router, as a link click would. */
export const pushRoute = (page: Page, path: string) => page.evaluate((to) => {
  const app = (window as unknown as { useNuxtApp: () => { $router: { push: (to: string) => Promise<unknown> } } }).useNuxtApp()
  return app.$router.push(to)
}, path)

/**
 * Collects the names of the scripts and stylesheets that carry MapLibre, as
 * they download: an empty list means the page shipped no map.
 */
export function watchMapLibreDownloads(page: Page): string[] {
  const marked: string[] = []
  page.on('response', async (response) => {
    const type = response.request().resourceType()
    if (type === 'script' || type === 'stylesheet') {
      try {
        if ((await response.text()).includes('maplibregl-')) {
          marked.push(response.url())
        }
      } catch {
        // A response that was aborted mid-flight has no body to inspect.
      }
    }
  })
  return marked
}

/**
 * Records every CSP violation, from the browser's own event and from its console.
 * A helper, not part of the fixture: it must run before the first navigation and
 * only the tests that assert on the policy read it. It is the stronger of the
 * two collectors the specs used to carry, so the gates see what security sees.
 */
export async function collectCspViolations(page: Page): Promise<string[]> {
  const violations: string[] = []
  page.on('console', (message) => {
    if (/CSP-VIOLATION|Content Security Policy|Refused to/i.test(message.text())) {
      violations.push(message.text().slice(0, 200))
    }
  })
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (event) => {
    console.error(`CSP-VIOLATION ${event.violatedDirective} ${event.blockedURI}`)
  }))
  return violations
}

/** The full detail of a captured listing. */
export const detailOf = (id: string): Listing => read<ListingResponse>(`listings/show/${id}.json`).data

/** The listings of one captured feed page. */
export const feedOf = (file: string): Listing[] => read<ListingPage>(`listings/index/${file}`).data

/** A rent pin that exists on the map but has no captured detail page: the page must explain it. */
export const uncapturedPinId = ((): string => {
  const id = read<MapResponse>('listings/map/rent.json').data.find(pin => !existsSync(new URL(`../../fixtures/listings/show/${pin.id}.json`, import.meta.url)))?.id
  if (id === undefined) {
    throw new Error('Every rent pin has a captured detail page')
  }
  return id
})()

/** How many photos a captured listing carries. */
export const imageCountOf = (id: string): number => detailOf(id).property.media.filter(media => media.type === 'image').length
