import type { MapResponse } from '#shared/types/api'

export default defineEventHandler(event =>
  laravel<MapResponse>(event, '/listings/map', toApiQuery(toMapQuery(parseSearchQuery(getQuery(event))))))
