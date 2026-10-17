import type { SearchQuery } from '../../shared/utils/search-query'

/** What a search needs from the reference data: ids by name, and some amenity ids. */
export interface Reference {
  locationId: (name: string) => string
  typeId: (name: string) => string
  amenityIds: string[]
}

/** No furnished two-bedroom rental in Bonapriso under 60 000: the empty state the specs open. */
export const emptySearch = (ref: Reference): SearchQuery => ({
  type: 'rent', location_id: ref.locationId('Bonapriso'), min_bedrooms: 2, max_bedrooms: 2, is_furnished: true, max_price: 60000,
})

/** The empty search with four amenities: its empty state must still make at most 8 counts. */
export const emptySearchWithAmenities = (ref: Reference): SearchQuery => ({ ...emptySearch(ref), amenity_ids: ref.amenityIds.slice(0, 4) })

/** Every search a spec states a count for. The global setup asks Laravel for each total. */
export function countedSearches(ref: Reference): SearchQuery[] {
  const empty = emptySearch(ref)
  const makepe = ref.locationId('Makepe')
  return [
    { type: 'rent' },
    { type: 'sale' },
    { type: 'rent', location_id: makepe },
    { type: 'rent', location_id: makepe, property_type_id: ref.typeId('Apartment'), min_bedrooms: 1, max_bedrooms: 1 },
    empty,
    emptySearchWithAmenities(ref),
    { ...empty, max_price: 90000 },
    { ...empty, location_id: ref.locationId('Bonanjo') },
    { ...empty, location_id: ref.locationId('Akwa') },
    { ...empty, location_id: ref.locationId('New Bell') },
  ]
}
