import { createError, type H3Event } from 'h3'

export function uuidParam(event: H3Event): string {
  const id = getRouterParam(event, 'id')
  if (!isUuid(id)) {
    throw createError({ statusCode: 404, statusMessage: 'Unknown record' })
  }
  return id
}

export const PROPERTY_FIELDS = ['title', 'property_type_id', 'location_id', 'bedrooms', 'bathrooms', 'toilets', 'size', 'is_furnished', 'description', 'amenity_ids']
export const LISTING_FIELDS = ['type', 'price', 'visit_fee', 'available_from']
