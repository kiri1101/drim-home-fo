import type { LocationNode, MarketType } from '../types/api'

/**
 * The public search, normalised. One object drives three serialisations that
 * must never drift apart:
 *
 * - the page URL (`toRouteQuery`) — shareable, bookmarkable, server-renderable;
 * - the request to our own server routes (`toFetchQuery`);
 * - the canonical Laravel query (`toApiQuery`), which is also the key a fixture
 *   is captured under and looked up by.
 *
 * Keep this file free of value imports: scripts/capture-fixtures.mjs runs it
 * directly under Node's type stripping, outside Nuxt.
 */
export interface SearchQuery {
  type: MarketType
  location_id?: string
  property_type_id?: string
  min_price?: number
  max_price?: number
  min_bedrooms?: number
  max_bedrooms?: number
  is_furnished?: boolean
  amenity_ids?: string[]
  sort_by?: SortField
  sort_direction?: SortDirection
  page?: number
  per_page?: number
}

export type SortField = 'created_at' | 'price' | 'available_from'
export type SortDirection = 'asc' | 'desc'

/** The API's ceiling: `SearchListingRequest` validates `per_page` as max 50. */
export const MAX_PER_PAGE = 50
export const FEED_PER_PAGE = 24
export const HOME_PER_PAGE = 8
export const COUNT_PER_PAGE = 1

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SORT_FIELDS: readonly string[] = ['created_at', 'price', 'available_from']
const SORT_DIRECTIONS: readonly string[] = ['asc', 'desc']
const KEY_ORDER = [
  'is_furnished', 'location_id', 'max_bedrooms', 'max_price', 'min_bedrooms', 'min_price',
  'page', 'per_page', 'property_type_id', 'sort_by', 'sort_direction', 'type',
] as const

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value)
}

function firstString(value: unknown): string | undefined {
  const candidate = Array.isArray(value) ? value[0] : value
  return typeof candidate === 'string' && candidate !== '' ? candidate : undefined
}

function strings(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string')
  }
  return typeof value === 'string' ? [value] : []
}

function wholeNumber(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): number | undefined {
  const raw = firstString(value)
  if (raw === undefined || !/^\d+$/.test(raw)) {
    return undefined
  }
  const parsed = Number(raw)
  return parsed >= min && parsed <= max ? parsed : undefined
}

/**
 * Bounds keep every accepted price finite, below `Number.MAX_SAFE_INTEGER` and
 * printed without an exponent by `String()`, so no hand-edited URL can carry
 * `Infinity`, `1e+21` or `1e-7` into a request or a fixture key.
 */
function amount(value: unknown): number | undefined {
  const raw = firstString(value)
  return raw !== undefined && /^\d{1,15}(\.\d{1,2})?$/.test(raw) ? Number(raw) : undefined
}

function flag(value: unknown): boolean | undefined {
  const raw = firstString(value)
  if (raw === '1' || raw === 'true') {
    return true
  }
  if (raw === '0' || raw === 'false') {
    return false
  }
  return undefined
}

/** Removes undefined fields, an empty amenity list, the default sort and page 1. */
export function compactQuery(query: SearchQuery): SearchQuery {
  const out: SearchQuery = { type: query.type }
  for (const key of KEY_ORDER) {
    const value = query[key]
    if (value !== undefined && key !== 'type') {
      Object.assign(out, { [key]: value })
    }
  }
  if (query.amenity_ids !== undefined && query.amenity_ids.length > 0) {
    out.amenity_ids = [...new Set(query.amenity_ids)].sort()
  }
  if (out.sort_by === undefined) {
    delete out.sort_direction
  } else {
    out.sort_direction ??= 'desc'
    if (out.sort_by === 'created_at' && out.sort_direction === 'desc') {
      delete out.sort_by
      delete out.sort_direction
    }
  }
  if (out.page === 1) {
    delete out.page
  }
  return out
}

/** Reads a search from any untrusted record — a URL query, a form, a request. Never throws. */
export function parseSearchQuery(raw: Record<string, unknown>): SearchQuery {
  const query: SearchQuery = { type: firstString(raw.type) === 'sale' ? 'sale' : 'rent' }

  const location = firstString(raw.location_id)
  if (isUuid(location)) {
    query.location_id = location
  }
  const propertyType = firstString(raw.property_type_id)
  if (isUuid(propertyType)) {
    query.property_type_id = propertyType
  }

  query.min_price = amount(raw.min_price)
  query.max_price = amount(raw.max_price)
  if (query.min_price !== undefined && query.max_price !== undefined && query.max_price < query.min_price) {
    query.max_price = undefined
  }

  query.min_bedrooms = wholeNumber(raw.min_bedrooms, 0)
  query.max_bedrooms = wholeNumber(raw.max_bedrooms, 0)
  if (query.min_bedrooms !== undefined && query.max_bedrooms !== undefined && query.max_bedrooms < query.min_bedrooms) {
    query.max_bedrooms = undefined
  }

  query.is_furnished = flag(raw.is_furnished)
  query.amenity_ids = strings(raw.amenity_ids ?? raw['amenity_ids[]']).filter(isUuid)

  const sortBy = firstString(raw.sort_by)
  if (sortBy !== undefined && SORT_FIELDS.includes(sortBy)) {
    query.sort_by = sortBy as SortField
    const direction = firstString(raw.sort_direction)
    query.sort_direction = direction !== undefined && SORT_DIRECTIONS.includes(direction) ? direction as SortDirection : 'desc'
  }

  query.page = wholeNumber(raw.page, 1)
  query.per_page = wholeNumber(raw.per_page, 1, MAX_PER_PAGE)

  return compactQuery(query)
}

function scalar(value: string | number | boolean): string {
  return typeof value === 'boolean' ? (value ? '1' : '0') : String(value)
}

/**
 * The canonical Laravel query: keys alphabetical, defaults dropped, arrays in
 * Laravel's `key[]=` form. Laravel ignores parameter order; a fixture key does not.
 */
export function toApiQuery(query: SearchQuery): string {
  const canonical = compactQuery(query)
  const pairs: string[] = (canonical.amenity_ids ?? []).map(id => `amenity_ids[]=${encodeURIComponent(id)}`)
  for (const key of KEY_ORDER) {
    const value = canonical[key]
    if (value !== undefined) {
      pairs.push(`${key}=${encodeURIComponent(scalar(value))}`)
    }
  }
  return pairs.join('&')
}

/**
 * `/listings/map` takes fewer filters than the feed: no location (the viewport
 * bounds it), no `max_bedrooms` (drim-home#164), no sort and no paging.
 */
export function toMapQuery(query: SearchQuery): SearchQuery {
  return compactQuery({
    type: query.type,
    property_type_id: query.property_type_id,
    min_price: query.min_price,
    max_price: query.max_price,
    min_bedrooms: query.min_bedrooms,
    is_furnished: query.is_furnished,
    amenity_ids: query.amenity_ids,
  })
}

function toRecord(query: SearchQuery, withPerPage: boolean): Record<string, string | string[]> {
  const canonical = compactQuery(query)
  const out: Record<string, string | string[]> = {}
  for (const key of KEY_ORDER) {
    const value = canonical[key]
    if (value !== undefined && (withPerPage || key !== 'per_page')) {
      out[key] = scalar(value)
    }
  }
  if (canonical.amenity_ids !== undefined) {
    out.amenity_ids = canonical.amenity_ids
  }
  return out
}

/** For `/recherche?…` links and `navigateTo`. Page size is not part of a shareable URL. */
export function toRouteQuery(query: SearchQuery): Record<string, string | string[]> {
  return toRecord(query, false)
}

/** For requests to our own `/api/*` routes. */
export function toFetchQuery(query: SearchQuery): Record<string, string | string[]> {
  return toRecord(query, true)
}

/** The same search as a one-row request: only `meta.total` is read. */
export function countQuery(query: SearchQuery): SearchQuery {
  return compactQuery({ ...query, sort_by: undefined, sort_direction: undefined, page: undefined, per_page: COUNT_PER_PAGE })
}

export const fixtureKeys = {
  listings: (query: SearchQuery): string => `listings?${toApiQuery(query)}`,
  map: (query: SearchQuery): string => `listings/map?${toApiQuery(toMapQuery(query))}`,
  listing: (id: string): string => `listings/${id}`,
  tree: 'locations/tree',
  propertyTypes: 'property-types',
  amenities: 'amenities',
} as const

/** The filter-sheet badge: one per group, one per amenity. Location, type and sort are not filters here. */
export function activeFilterCount(query: SearchQuery): number {
  const groups = [
    query.property_type_id !== undefined,
    query.min_price !== undefined || query.max_price !== undefined,
    query.min_bedrooms !== undefined || query.max_bedrooms !== undefined,
    query.is_furnished !== undefined,
  ]
  return groups.filter(Boolean).length + (query.amenity_ids?.length ?? 0)
}

export type RelaxationKind = 'property_type' | 'bedrooms' | 'furnished' | 'price' | 'amenity'

export interface Relaxation {
  kind: RelaxationKind
  amenityId?: string
  query: SearchQuery
}

/** Half again, rounded to two significant figures: 60 000 → 90 000, 250 000 → 380 000. */
export function widenPrice(price: number): number {
  const target = price * 1.5
  const step = 10 ** Math.max(0, Math.floor(Math.log10(target)) - 1)
  return Math.round(target / step) * step
}

/**
 * Each search exactly one criterion looser, as count queries — what the empty
 * state offers under "Retirez un critère". Location is not relaxed here:
 * neighbouring areas are offered separately.
 */
export function relaxationsOf(query: SearchQuery): Relaxation[] {
  const base = countQuery(query)
  const out: Relaxation[] = []
  if (query.property_type_id !== undefined) {
    out.push({ kind: 'property_type', query: compactQuery({ ...base, property_type_id: undefined }) })
  }
  if (query.min_bedrooms !== undefined || query.max_bedrooms !== undefined) {
    out.push({ kind: 'bedrooms', query: compactQuery({ ...base, min_bedrooms: undefined, max_bedrooms: undefined }) })
  }
  if (query.is_furnished !== undefined) {
    out.push({ kind: 'furnished', query: compactQuery({ ...base, is_furnished: undefined }) })
  }
  if (query.max_price !== undefined) {
    out.push({ kind: 'price', query: compactQuery({ ...base, max_price: widenPrice(query.max_price) }) })
  } else if (query.min_price !== undefined) {
    out.push({ kind: 'price', query: compactQuery({ ...base, min_price: undefined }) })
  }
  // All the amenities as one relaxation, never one per amenity: the empty
  // state counts each relaxation, and a hand-written URL can carry any number
  // of amenities (#28 item 2). That caps the counts at five relaxations plus
  // three neighbourhoods.
  const amenities = query.amenity_ids ?? []
  if (amenities.length > 0) {
    out.push({ kind: 'amenity', amenityId: amenities.length === 1 ? amenities[0] : undefined, query: compactQuery({ ...base, amenity_ids: undefined }) })
  }
  return out
}

/**
 * Where a looser-search link goes: the relaxed search as a page URL, with the
 * visitor's sort kept and the counting page size dropped (#28 item 4).
 */
export function looserSearch(relaxation: Relaxation, asked: SearchQuery): SearchQuery {
  return compactQuery({ ...relaxation.query, per_page: undefined, sort_by: asked.sort_by, sort_direction: asked.sort_direction })
}

export function findLocation(tree: LocationNode[], id: string, parent: LocationNode | null = null): { node: LocationNode, parent: LocationNode | null } | null {
  for (const node of tree) {
    if (node.id === id) {
      return { node, parent }
    }
    const found = findLocation(node.children ?? [], id, node)
    if (found !== null) {
      return found
    }
  }
  return null
}

function distanceKm(a: LocationNode, b: LocationNode): number {
  const rad = (degrees: number) => degrees * Math.PI / 180
  const [lat1, lng1, lat2, lng2] = [a.lat, a.lng, b.lat, b.lng].map(value => rad(Number(value))) as [number, number, number, number]
  const h = Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lng2 - lng1) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/** The sibling neighbourhoods closest to this one, nearest first (ties by name). */
export function nearestSiblings(tree: LocationNode[], id: string, limit = 3): LocationNode[] {
  const found = findLocation(tree, id)
  if (found === null || found.parent === null || found.node.lat === null || found.node.lng === null) {
    return []
  }
  const origin = found.node
  return (found.parent.children ?? [])
    .filter(node => node.id !== id && node.lat !== null && node.lng !== null)
    .map(node => ({ node, distance: distanceKm(origin, node) }))
    .sort((a, b) => a.distance - b.distance || a.node.name.localeCompare(b.node.name, 'fr'))
    .slice(0, limit)
    .map(entry => entry.node)
}

export function neighbourhoods(tree: LocationNode[]): LocationNode[] {
  return tree.flatMap(node => node.type === 'neighborhood' ? [node] : neighbourhoods(node.children ?? []))
}

/** The home page's neighbourhood chips: most listings first, then by name. */
export function topNeighbourhoods(tree: LocationNode[], limit = 6): LocationNode[] {
  return neighbourhoods(tree)
    .sort((a, b) => b.listing_count - a.listing_count || a.name.localeCompare(b.name, 'fr'))
    .slice(0, limit)
}
