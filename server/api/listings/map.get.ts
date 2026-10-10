import type { MapResponse } from '#shared/types/api'

export default defineEventHandler(event =>
  readFixture<MapResponse>(fixtureKeys.map(parseSearchQuery(getQuery(event)))))
