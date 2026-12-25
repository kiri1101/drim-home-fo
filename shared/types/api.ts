/**
 * The public API's wire format (`/api/v1`). Field names follow the Laravel
 * resources exactly; only fields a screen reads are typed. These describe
 * JSON, not a client model.
 */
export type MarketType = 'rent' | 'sale'

export interface Media {
  id: string
  type: 'image' | 'video'
  /** Null once an image is processed; a raw storage path otherwise (drim-home#178). */
  url: string | null
  mime_type: string
  size: number
  alt_text: string | null
  is_primary: boolean
  order: number
  /** `"{width}.{format}"` → URL; arrives as `[]` when empty (drim-home#192). */
  variants: Record<string, string> | []
  width: number | null
  height: number | null
}

export interface Currency { iso_code: string, symbol: string, decimal_places: number }
export interface Country { iso_code: string, name: string }
export interface PropertyType { id: string, name: string, description: string | null }
export interface Amenity { id: string, name: string }
export interface AmenityCategory { id: string, name: string, amenities: Amenity[] }

export interface ListingLocation {
  id: string
  type: 'country' | 'city' | 'neighborhood'
  type_label: string
  name: string
  lat: string | null
  /** `long` here; `lng` on the tree and the map (drim-home#188). */
  long: string | null
}

export interface PublicProfile {
  id: string
  agency_name: string | null
  bio: string | null
  avatar: Media | null
}

export interface PublicUser {
  id: string
  first_name: string
  last_name: string
  profile?: PublicProfile
  /** Present when eager-loaded; null for an agent with no score yet. */
  trust?: { score: string } | null
  created_at: string
}

export interface Property {
  id: string
  title: string
  description: string | null
  bedrooms: number
  bathrooms: number
  toilets: number
  size: string | null
  is_furnished: boolean
  property_type: PropertyType
  location: ListingLocation
  amenities?: Amenity[]
  /** Feed: at most three images, cover first. Detail: every image and video. */
  media: Media[]
  media_count?: number
  media_pending_count?: number
  created_at: string
  updated_at: string
}

export interface Listing {
  id: string
  type: MarketType
  type_label: string
  price: string
  currency: Currency
  country: Country
  visit_fee: string | null
  status: string
  status_label: string
  available_from: string | null
  property: Property
  user: PublicUser
  created_at: string
  updated_at: string
}

export interface ListingPageMeta {
  current_page: number
  from: number | null
  last_page: number
  path: string
  per_page: number
  to: number | null
  total: number
}

export interface ListingPage { data: Listing[], meta: ListingPageMeta }
export interface ListingResponse { data: Listing }

export interface MapPin {
  id: string
  lat: string
  lng: string
  price: string
  currency: string
  type: MarketType
  title: string
  bedrooms: number
  is_furnished: boolean
  property_type: string
  /** English-formatted; the client formats pins itself (drim-home#187). */
  price_label: string
  image: Media | null
}

export interface MapResponse { data: MapPin[], meta: { total: number, bounds_limited: boolean } }

export interface LocationNode {
  id: string
  name: string
  aliases?: string[]
  type: 'country' | 'city' | 'neighborhood'
  lat: string | null
  lng: string | null
  listing_count: number
  /** Absent on neighbourhood leaves: the API omits the key (drim-home issue #199). */
  children?: LocationNode[]
}

export interface DataEnvelope<T> { data: T }
