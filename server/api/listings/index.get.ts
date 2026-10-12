import type { ListingPage } from '#shared/types/api'

export default defineEventHandler(event =>
  readFixture<ListingPage>(fixtureKeys.listings(parseSearchQuery(getQuery(event)))))
