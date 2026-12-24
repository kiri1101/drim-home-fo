import type { ListingPage } from '#shared/types/api'

export default defineEventHandler(event =>
  laravel<ListingPage>(event, '/listings', { query: toApiQuery(parseSearchQuery(getQuery(event))) }))
