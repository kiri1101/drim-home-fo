import { existsSync, readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import type { AmenityCategory, Listing, ListingPage, ListingResponse, LocationNode, MapResponse, PropertyType } from '../../shared/types/api'
import { neighbourhoods, toRouteQuery, type SearchQuery } from '../../shared/utils/search-query'

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../../fixtures/${path}`, import.meta.url), 'utf8')) as T

export const tree = read<{ data: LocationNode[] }>('locations-tree.json').data
export const propertyTypes = read<{ data: PropertyType[] }>('property-types.json').data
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
export const STUB_MAP_STYLE = {
  version: 8,
  sources: {
    ground: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[9.5, 3.9], [9.9, 3.9], [9.9, 4.2], [9.5, 4.2], [9.5, 3.9]]] } } },
  },
  layers: [
    { id: 'paper', type: 'background', paint: { 'background-color': '#F2EDE5' } },
    { id: 'ground', type: 'fill', source: 'ground', paint: { 'fill-color': '#E9E2D6' } },
  ],
}

export async function stubMapStyle(page: Page, style: object = STUB_MAP_STYLE): Promise<void> {
  await page.route('**/styles/positron', route => route.fulfill({ json: style }))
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
