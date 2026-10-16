import { describe, expect, it } from 'vitest'
import type { Listing } from '../../shared/types/api'
import {
  availabilityLabel, bedroomsLabel, buildNameIndex, describeSearch, listingSummary, priceChipLabel,
  relaxationLabel, resultHeading, sortLabel,
} from '../../shared/utils/labels'
import { relaxationsOf, type SearchQuery } from '../../shared/utils/search-query'

const names = buildNameIndex(
  [{ id: 'dla', name: 'Douala', type: 'city', lat: null, lng: null, listing_count: 1, children: [
    { id: 'bonapriso', name: 'Bonapriso', type: 'neighborhood', lat: '4.02', lng: '9.69', listing_count: 1 },
  ] }],
  [{ id: 'apt', name: 'Apartment', description: null }],
  [{ id: 'cat', name: 'Luxury', amenities: [{ id: 'park', name: 'Parking' }] }],
)

describe('bedrooms', () => {
  it('reads like a person would say it', () => {
    expect([bedroomsLabel(0, 0), bedroomsLabel(1, 1), bedroomsLabel(2, 2), bedroomsLabel(4), bedroomsLabel(undefined, 2), bedroomsLabel(1, 3), bedroomsLabel()])
      .toEqual(['studio', '1 chambre', '2 chambres', 'au moins 4 chambres', 'jusqu’à 2 chambres', '1 à 3 chambres', null])
  })
})

describe('the empty state', () => {
  const empty: SearchQuery = { type: 'rent', location_id: 'bonapriso', min_bedrooms: 2, max_bedrooms: 2, is_furnished: true, max_price: 60000 }

  it('restates the search and counts its criteria in words', () => {
    expect(describeSearch(empty, names)).toBe(
      'Vous cherchez : 2 chambres · meublé · Bonapriso · moins de 60 000 FCFA par mois. '
      + 'Aucune annonce ne réunit ces quatre critères aujourd’hui.',
    )
  })

  it('words a sale budget without a monthly unit', () => {
    const sale: SearchQuery = { type: 'sale', max_price: 20000000 }
    expect(describeSearch(sale, names)).toMatch(/moins de 20\s000\s000 FCFA/)
    expect(describeSearch(sale, names)).not.toContain('par mois')
  })

  it('says so plainly when there are no criteria at all', () => {
    expect(describeSearch({ type: 'rent' }, names)).toBe('Aucun logement n’est proposé à la location pour le moment.')
    expect(describeSearch({ type: 'sale' }, names)).toBe('Aucun bien n’est proposé à la vente pour le moment.')
  })

  it('uses the singular sentence for a single criterion', () => {
    expect(describeSearch({ type: 'rent', is_furnished: true }, names))
      .toBe('Vous cherchez : meublé. Aucune annonce ne correspond à ce critère aujourd’hui.')
  })

  it('names several relaxed amenities as one choice', () => {
    const asked: SearchQuery = { type: 'rent', amenity_ids: ['a', 'b'] }
    expect(relaxationLabel(relaxationsOf(asked).at(-1)!, asked, names)).toBe('Sans les équipements choisis')
  })

  it('names each relaxation', () => {
    expect(relaxationsOf(empty).map(r => relaxationLabel(r, empty, names)))
      // Guillemets carry no-break spaces so they never wrap away from their words.
      .toEqual(['Sans « 2 chambres »', 'Sans « meublé »', 'Jusqu’à 90 000 FCFA'])
  })
})

describe('headings and chips', () => {
  it('counts rentals as logements and sales as biens à vendre', () => {
    expect([resultHeading(1, 'rent'), resultHeading(4285, 'rent'), resultHeading(715, 'sale'), resultHeading(0, 'sale')])
      .toEqual(['1 logement', '4 285 logements', '715 biens à vendre', '0 bien à vendre'])
  })

  it('summarises a price filter on its chip', () => {
    expect([priceChipLabel({ type: 'rent', max_price: 100000 }), priceChipLabel({ type: 'rent', min_price: 50000, max_price: 150000 }), priceChipLabel({ type: 'rent' })])
      .toEqual(['Moins de 100 000', '50 000 – 150 000', 'Prix'])
  })

  it('names the sort', () => {
    expect([sortLabel({ type: 'rent' }), sortLabel({ type: 'rent', sort_by: 'price', sort_direction: 'asc' })]).toEqual(['Plus récentes', 'Prix croissant'])
  })
})

describe('listings', () => {
  const listing = {
    property: { bedrooms: 2, size: '60.00', location: { name: 'Makepe' }, property_type: { name: 'Apartment' } },
  } as unknown as Listing

  it('summarises a tile in one line', () => {
    expect(listingSummary(listing)).toBe('2 chambres · 60 m² · Makepe')
    expect(listingSummary({ property: { ...listing.property, bedrooms: 0, property_type: { name: 'Studio' } } } as unknown as Listing))
      .toBe('Studio · 60 m² · Makepe')
  })

  it('states availability in the Douala calendar', () => {
    const now = new Date('2026-10-10T09:00:00Z')
    expect([availabilityLabel(null, now), availabilityLabel('2026-10-01', now), availabilityLabel('2026-11-12', now)])
      .toEqual(['Disponible immédiatement', 'Disponible immédiatement', 'Disponible à partir du 12 novembre 2026'])
  })
})
