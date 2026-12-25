import type { MapResponse } from '#shared/types/api'

export default defineEventHandler(event =>
  laravel<MapResponse>(event, '/listings/map', { query: toApiQuery(toMapQuery(parseSearchQuery(getQuery(event)))) }))
