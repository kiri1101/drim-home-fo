import type { ListingResponse } from '#shared/types/api'

export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id')
  if (!isUuid(id)) {
    throw createError({ statusCode: 404, statusMessage: 'Listing not found' })
  }
  return readFixture<ListingResponse>(fixtureKeys.listing(id))
})
