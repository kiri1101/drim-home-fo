import type { DataEnvelope, PropertyType } from '#shared/types/api'

/** Every page needs it and it rarely changes: kept here for 10 minutes and refreshed in the background (spec §1). */
export default defineCachedEventHandler(
  event => laravel<DataEnvelope<PropertyType[]>>(event, '/property-types'),
  { name: 'property-types', maxAge: 600, swr: true },
)
