import { readFileSync } from 'node:fs'
import { expect, test as base, type Page } from '@playwright/test'
import type { Listing } from '../../shared/types/api'
import { countQuery, neighbourhoods, toApiQuery, toRouteQuery, type SearchQuery } from '../../shared/utils/search-query'
import { emptySearch, MAKEPE, type Reference } from './searches'
import { SNAPSHOT_FILE, type ApiSnapshot } from './snapshot'

/** What Laravel answered when this run began (global-setup.ts). */
export const snapshot = JSON.parse(readFileSync(SNAPSHOT_FILE, 'utf8')) as ApiSnapshot

export const firstRentListing = snapshot.feeds.rentP1[0]!
export const firstRentListingOnPage2 = snapshot.feeds.rentP2[0]!
export const firstSaleListing = snapshot.feeds.saleP1[0]!
export const amenityId = snapshot.amenities[0]?.amenities[0]?.id ?? ''
export const { threePhotoSaleId, unscoredId } = snapshot

/** A pin of the rent map that is not on the first page of the rent feed: it can only come from the map endpoint. */
export const pinOnlyId = ((): string => {
  const onFirstPage = new Set(snapshot.feeds.rentP1.map(listing => listing.id))
  const id = snapshot.rentPins.find(pin => !onFirstPage.has(pin.id))?.id
  if (id === undefined) {
    throw new Error('Every rent pin is also on the first page')
  }
  return id
})()

/** The total Laravel gave for a search a spec counts; the search must be listed in searches.ts. */
export function totalOf(query: SearchQuery): number {
  const total = snapshot.totals[toApiQuery(countQuery(query))]
  if (total === undefined) {
    throw new Error(`No total for ${toApiQuery(query)}: add the search to countedSearches() in searches.ts`)
  }
  return total
}

/**
 * A number as a pattern, with any space between groups of three. Written
 * here rather than borrowed from the app's formatter, so a test cannot pass
 * by reusing the code it checks.
 */
export function digits(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\\s')
}

/** The rent feed's heading for a total: "4 285 logements", "1 logement". */
export const rentCount = (total: number): RegExp => new RegExp(`^${digits(total)}\\slogements?$`)

/** The sale feed's heading for a total: "715 biens à vendre". */
export const saleCount = (total: number): RegExp => new RegExp(`^${digits(total)}\\sbiens? à vendre$`)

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
  const hood = neighbourhoods(snapshot.tree).find(node => node.name === name)
  if (!hood) {
    throw new Error(`No neighbourhood ${name}`)
  }
  return hood.id
}

export function typeId(name: string): string {
  const type = snapshot.propertyTypes.find(item => item.name === name)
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

const reference: Reference = { locationId, typeId, emptyCase: snapshot.emptyCase, amenityIds: snapshot.amenities.flatMap(category => category.amenities.map(amenity => amenity.id)) }

export const EMPTY_SEARCH: SearchQuery = emptySearch(reference)
export const EMPTY_SEARCH_WITH_AMENITIES: SearchQuery = { ...EMPTY_SEARCH, amenity_ids: reference.amenityIds.slice(0, 4) }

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

/** Where listing photos load from: the same build-time origin as `nuxt.config.ts`. */
export const MEDIA_ORIGIN = new URL(process.env.NUXT_MEDIA_ORIGIN ?? 'http://localhost:8000').origin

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

export { expect, MAKEPE }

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

/** The full detail of a listing the snapshot holds. */
export function detailOf(id: string): Listing {
  const listing = snapshot.details[id]
  if (listing === undefined) {
    throw new Error(`No detail for ${id} in the snapshot: global-setup.ts fetches the first of each feed and the special cases`)
  }
  return listing
}
