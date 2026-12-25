import { describe, expect, it } from 'vitest'
import type { LocationNode } from '../../shared/types/api'
import {
  activeFilterCount, compactQuery, countQuery, findLocation, nearestSiblings, looserSearch, parseSearchQuery, relaxationsOf,
  toApiQuery, toFetchQuery, toMapQuery, toRouteQuery, topNeighbourhoods, widenPrice,
} from '../../shared/utils/search-query'

const A = '1ceb380f-f9f6-44cd-ab3e-e0b525a903da'
const B = '0ce78c3a-e2dc-4b1e-ae72-4c727ce1f570'
const C = 'f9d12892-d2f3-443f-8d01-c767841e65a4'

describe('parseSearchQuery', () => {
  it.each([
    ['type', 'foo'],
    ['location_id', 'x'],
    ['property_type_id', 'not-a-uuid'],
    ['min_price', '-1'],
    ['max_price', 'abc'],
    ['min_bedrooms', '1.5'],
    ['max_bedrooms', '-2'],
    ['is_furnished', 'maybe'],
    ['amenity_ids', ['nope', '']],
    ['sort_by', 'rating'],
    ['page', '0'],
    ['per_page', '51'],
    ['type', ''],
    ['type', ['', '']],
  ])('drops a hostile %s (%j) and defaults to renting', (field, hostileValue) => {
    expect(parseSearchQuery({ [field]: hostileValue })).toEqual({ type: 'rent' })
  })

  it('falls back to a descending sort when the direction is invalid', () => {
    expect(parseSearchQuery({ sort_by: 'price', sort_direction: 'sideways' }))
      .toEqual({ type: 'rent', sort_by: 'price', sort_direction: 'desc' })
  })

  it('keeps every valid filter, normalised', () => {
    expect(parseSearchQuery({
      type: 'sale', location_id: A, property_type_id: B, min_price: '1000', max_price: '5000',
      min_bedrooms: '2', max_bedrooms: '3', is_furnished: '1', amenity_ids: [C, C], sort_by: 'price', page: '2', per_page: '24',
    })).toEqual({
      type: 'sale', location_id: A, property_type_id: B, min_price: 1000, max_price: 5000, min_bedrooms: 2,
      max_bedrooms: 3, is_furnished: true, amenity_ids: [C], sort_by: 'price', sort_direction: 'desc', page: 2, per_page: 24,
    })
  })

  it('drops an upper bound below its lower bound instead of sending a query the API rejects', () => {
    expect(parseSearchQuery({ min_price: '5000', max_price: '1000', min_bedrooms: '3', max_bedrooms: '1' }))
      .toEqual({ type: 'rent', min_price: 5000, min_bedrooms: 3 })
  })

  it('treats the default sort and page 1 as absent, so equal searches share one key', () => {
    expect(parseSearchQuery({ sort_by: 'created_at', sort_direction: 'desc', page: '1' })).toEqual({ type: 'rent' })
  })

  it('accepts Laravel’s bracketed array key', () => {
    expect(parseSearchQuery({ 'amenity_ids[]': [C] }).amenity_ids).toEqual([C])
  })

  it.each(['9'.repeat(400), '1e21', '0.0000001', '0x10', ' 5', '-1', ''])('drops the malformed price %j for both bounds', (value) => {
    expect(parseSearchQuery({ min_price: value })).toEqual({ type: 'rent' })
    expect(parseSearchQuery({ max_price: value })).toEqual({ type: 'rent' })
  })

  it('keeps zero bounds and an explicit "not furnished"', () => {
    expect(parseSearchQuery({ min_bedrooms: '0', max_bedrooms: '0', is_furnished: '0' }))
      .toEqual({ type: 'rent', min_bedrooms: 0, max_bedrooms: 0, is_furnished: false })
  })
})

describe('serialisations', () => {
  const query = parseSearchQuery({ type: 'rent', location_id: A, amenity_ids: [C], is_furnished: '1', max_price: '60000', per_page: '24' })

  it('writes the canonical API query with sorted keys and Laravel array syntax', () => {
    expect(toApiQuery(query)).toBe(`amenity_ids[]=${C}&is_furnished=1&location_id=${A}&max_price=60000&per_page=24&type=rent`)
  })

  it('round-trips every field through the server-route query without changing the Laravel query', () => {
    const full = parseSearchQuery({
      type: 'sale', location_id: A, property_type_id: B, min_price: '1000', max_price: '5000', min_bedrooms: '2', max_bedrooms: '3',
      is_furnished: '1', amenity_ids: [C], sort_by: 'price', sort_direction: 'asc', page: '2', per_page: '24',
    })
    expect(toApiQuery(parseSearchQuery(toFetchQuery(full)))).toBe(toApiQuery(full))
    expect(parseSearchQuery(toFetchQuery(full))).toEqual(compactQuery(full))
  })

  it('round-trips the short search without changing the Laravel query', () => {
    expect(toApiQuery(parseSearchQuery(toFetchQuery(query)))).toBe(toApiQuery(query))
  })

  it('keeps per_page out of the page URL but in the server-route query', () => {
    expect(toRouteQuery(query)).not.toHaveProperty('per_page')
    expect(toFetchQuery(query).per_page).toBe('24')
  })

  it('sends the map only the filters its endpoint accepts', () => {
    expect(toMapQuery({ ...query, max_bedrooms: 2, min_bedrooms: 1, sort_by: 'price', sort_direction: 'asc', page: 3 }))
      .toEqual({ type: 'rent', amenity_ids: [C], is_furnished: true, max_price: 60000, min_bedrooms: 1 })
  })
})

describe('counts and relaxations', () => {
  const empty = parseSearchQuery({ type: 'rent', location_id: A, min_bedrooms: '2', max_bedrooms: '2', is_furnished: '1', max_price: '60000', sort_by: 'price', page: '3' })

  it('turns a search into a one-row count query with no sort or page', () => {
    expect(countQuery(empty)).toEqual({ type: 'rent', location_id: A, min_bedrooms: 2, max_bedrooms: 2, is_furnished: true, max_price: 60000, per_page: 1 })
  })

  it('counts each filter group once, and each amenity on its own', () => {
    expect(activeFilterCount(empty)).toBe(3)
    expect(activeFilterCount({ type: 'rent', property_type_id: B, min_bedrooms: 1, max_bedrooms: 1 })).toBe(2)
    expect(activeFilterCount({ type: 'rent', amenity_ids: [B, C] })).toBe(2)
  })

  it('offers each one-criterion-looser search, widening the price rather than dropping it', () => {
    expect(relaxationsOf(empty).map(r => [r.kind, toApiQuery(r.query)])).toEqual([
      ['bedrooms', `is_furnished=1&location_id=${A}&max_price=60000&per_page=1&type=rent`],
      ['furnished', `location_id=${A}&max_bedrooms=2&max_price=60000&min_bedrooms=2&per_page=1&type=rent`],
      ['price', `is_furnished=1&location_id=${A}&max_bedrooms=2&max_price=90000&min_bedrooms=2&per_page=1&type=rent`],
    ])
  })

  it('relaxes all the amenities as one, so the empty state counts at most five relaxations (#28 item 2)', () => {
    const asked = parseSearchQuery({
      type: 'rent', location_id: A, property_type_id: B, min_bedrooms: '2', max_bedrooms: '2', is_furnished: '1', max_price: '60000',
      amenity_ids: [C, '2b1e0f0e-5d9d-4b6a-9b8a-0c7d0a1b2c3d', '6f4c8a2e-1b3d-4e5f-8a9b-0c1d2e3f4a5b', '9a8b7c6d-5e4f-4a3b-9c2d-1e0f2a3b4c5d'],
    })
    const relaxations = relaxationsOf(asked)
    expect(relaxations.map(relaxation => relaxation.kind)).toEqual(['property_type', 'bedrooms', 'furnished', 'price', 'amenity'])
    expect(relaxations.at(-1)!.query.amenity_ids).toBeUndefined()
    expect(relaxations.at(-1)!.amenityId).toBeUndefined()
  })

  it('names the amenity when only one was asked for', () => {
    const relaxation = relaxationsOf(parseSearchQuery({ type: 'rent', amenity_ids: [C] })).at(-1)!
    expect(relaxation.kind).toBe('amenity')
    expect(relaxation.amenityId).toBe(C)
  })

  it('links a looser search with the sort the visitor chose, as a page URL (#28 item 4)', () => {
    const asked = parseSearchQuery({ type: 'rent', max_price: '60000', sort_by: 'price', sort_direction: 'asc' })
    const looser = looserSearch(relaxationsOf(asked)[0]!, asked)
    expect(looser).toEqual({ type: 'rent', max_price: 90000, sort_by: 'price', sort_direction: 'asc' })
  })

  it('widens a price by half, to two significant figures', () => {
    expect([60_000, 100_000, 250_000, 18_500_000].map(widenPrice)).toEqual([90_000, 150_000, 380_000, 28_000_000])
  })
})

describe('the location tree', () => {
  const hood = (name: string, lat: string, lng: string, count: number): LocationNode =>
    ({ id: name, name, type: 'neighborhood', lat, lng, listing_count: count })
  const tree: LocationNode[] = [{
    id: 'cm', name: 'Cameroon', type: 'country', lat: null, lng: null, listing_count: 9, children: [{
      id: 'dla', name: 'Douala', type: 'city', lat: '4.05', lng: '9.76', listing_count: 9, children: [
        hood('Bonapriso', '4.0208', '9.6964', 500), hood('Bonanjo', '4.0282', '9.6897', 500),
        hood('New Bell', '4.0321', '9.7160', 220), hood('Akwa', '4.0435', '9.6966', 1500),
        hood('Deido', '4.0583', '9.7053', 500), hood('Kotto', '4.0592', '9.7530', 224), hood('Makepe', '4.0672', '9.7341', 224),
        // Next door to Bonapriso, with nothing listed yet: most of the reviewed list looks like this.
        hood('Bali', '4.0215', '9.6960', 0),
      ],
    }],
  }]

  it('finds the nearest sibling neighbourhoods, nearest first', () => {
    expect(nearestSiblings(tree, 'Bonapriso', 3).map(n => n.name)).toEqual(['Bonanjo', 'New Bell', 'Akwa'])
  })

  it('suggests only neighbourhoods that have listings, however near an empty one is (#69)', () => {
    expect(nearestSiblings(tree, 'Bonapriso', 3).map(n => n.name)).not.toContain('Bali')
  })

  it('finds a location past leaves that omit children', () => {
    expect(findLocation(tree, 'Makepe')?.node.name).toBe('Makepe')
  })

  it('returns no siblings for an unknown location', () => {
    expect(nearestSiblings(tree, 'nowhere')).toEqual([])
  })

  it('ranks the home page’s neighbourhoods by listings, then by name', () => {
    expect(topNeighbourhoods(tree, 6).map(n => n.name)).toEqual(['Akwa', 'Bonanjo', 'Bonapriso', 'Deido', 'Kotto', 'Makepe'])
  })
})
