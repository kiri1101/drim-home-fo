import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import type { ListingPage, LocationNode, PropertyType } from '../../shared/types/api'
import { neighbourhoods, toRouteQuery, type SearchQuery } from '../../shared/utils/search-query'

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../../fixtures/${path}`, import.meta.url), 'utf8')) as T

export const tree = read<{ data: LocationNode[] }>('locations-tree.json').data
export const propertyTypes = read<{ data: PropertyType[] }>('property-types.json').data
export const firstRentListing = read<ListingPage>('listings/index/rent.p1.json').data[0]
export const firstSaleListing = read<ListingPage>('listings/index/sale.p1.json').data[0]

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

/** A blank local map style, so no browser test depends on the real tile server. */
export const BLANK_MAP_STYLE = { version: 8, sources: {}, layers: [{ id: 'paper', type: 'background', paint: { 'background-color': '#F2EDE5' } }] }

export async function stubMapStyle(page: Page, style: object = BLANK_MAP_STYLE): Promise<void> {
  await page.route('**/styles/positron', route => route.fulfill({ json: style }))
}
