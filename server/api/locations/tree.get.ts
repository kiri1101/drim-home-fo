import type { DataEnvelope, LocationNode } from '#shared/types/api'

/**
 * Every page needs it and it rarely changes: kept here for 10 minutes and refreshed in the background (spec §1).
 * One key, whatever the query string: Nitro's default key is the whole URL, so `?x=1`, `?x=2`… would each skip
 * the cache and add an entry that never expires.
 */
export default defineCachedEventHandler(
  event => laravel<DataEnvelope<LocationNode[]>>(event, '/locations/tree'),
  { name: 'locations-tree', getKey: () => 'all', maxAge: 600, swr: true },
)
