import type { Listing, Media } from '#shared/types/api'

export function makeMedia(overrides: Partial<Media> = {}): Media {
  const id = overrides.id ?? '11111111-1111-4111-8111-111111111111'
  return {
    id, type: 'image', url: null, mime_type: 'image/jpeg', size: 1000, alt_text: 'Séjour', is_primary: true, order: 0,
    variants: { '400.webp': `https://drim-home.test/storage/m/${id}/400.webp`, '400.jpg': `https://drim-home.test/storage/m/${id}/400.jpg`, '800.webp': `https://drim-home.test/storage/m/${id}/800.webp`, '800.jpg': `https://drim-home.test/storage/m/${id}/800.jpg` },
    width: 1600, height: 1200, ...overrides,
  }
}

export function makeListing(overrides: { type?: Listing['type'], price?: string, mediaCount?: number, trust?: Listing['user']['trust'] | 'absent' } = {}): Listing {
  const mediaCount = overrides.mediaCount ?? 4
  const media = Array.from({ length: Math.min(3, mediaCount) }, (_, i) => makeMedia({ id: `2222222${i}-2222-4222-8222-222222222222`, order: i, is_primary: i === 0 }))
  const user: Listing['user'] = { id: 'u', first_name: 'Karlee', last_name: 'Hahn', created_at: '2026-10-05T12:00:00Z' }
  if (overrides.trust !== 'absent') {
    user.trust = overrides.trust === undefined ? { score: '61.37' } : overrides.trust
  }
  return {
    id: 'fb81b561-9bf6-5fb0-bb0a-4b907608cc68', type: overrides.type ?? 'rent', type_label: 'Rent', price: overrides.price ?? '120000.00',
    currency: { iso_code: 'XAF', symbol: 'FCFA', decimal_places: 0 }, country: { iso_code: 'CM', name: 'Cameroon' },
    visit_fee: '3000.00', status: 'active', status_label: 'Active', available_from: null,
    property: {
      id: 'p', title: 'Appartement à Makepe', description: null, bedrooms: 2, bathrooms: 1, toilets: 1, size: '60.00', is_furnished: false,
      property_type: { id: 't', name: 'Apartment', description: null },
      location: { id: 'l', type: 'neighborhood', type_label: 'Neighborhood', name: 'Makepe', lat: '4.06', long: '9.73' },
      media, media_count: mediaCount, created_at: '2026-10-05T12:00:00Z', updated_at: '2026-10-05T12:00:00Z',
    },
    user, created_at: '2026-10-05T12:00:00Z', updated_at: '2026-10-05T12:00:00Z',
  }
}
