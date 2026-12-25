import type { DataEnvelope, Listing, ListingPageMeta, MarketType, Media, Property } from './api'

export type ListingStatus = 'draft' | 'active' | 'rented' | 'sold' | 'archived'
export type PhotoProblem = 'unreadable' | 'processing' | 'too_small' | 'too_blurred' | 'duplicate'

export interface OwnPhoto extends Media {
  problem: PhotoProblem | null
  duplicate_of: string | null
}

export interface PhotoSummary {
  required: number
  current: number
  processing: number
  to_fix: number
}

export interface OwnPhotos {
  data: OwnPhoto[]
  meta: PhotoSummary
}

export interface OwnProperty extends Omit<Property, 'bedrooms' | 'bathrooms' | 'toilets'> {
  bedrooms: number | null
  bathrooms: number | null
  toilets: number | null
}

export interface OwnListing extends Omit<Listing, 'user' | 'status' | 'property'> {
  status: ListingStatus
  property: OwnProperty
  photos: PhotoSummary
}

export interface OwnListingPage {
  data: OwnListing[]
  meta: ListingPageMeta & { counts: Record<ListingStatus, number>, active_limit: number | null }
}

export type OwnListingAnswer = DataEnvelope<OwnListing>
export type OwnPropertyAnswer = DataEnvelope<OwnProperty>

export interface PropertyForm {
  title: string
  property_type_id: string
  location_id: string
  bedrooms: number | null
  bathrooms: number | null
  toilets: number | null
  size: number | null
  is_furnished: boolean
  description: string | null
  amenity_ids: string[]
}

export interface ListingForm {
  type: MarketType
  price: number
  visit_fee: number
  available_from: string | null
}

export type DocumentType = 'cni' | 'passport'

export interface IdentityCheck {
  status: 'pending' | 'approved' | 'rejected'
  rejection_reason: string | null
  cooldown_until: string | null
  created_at: string
}
