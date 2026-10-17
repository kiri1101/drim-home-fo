import type { ListingPage } from '#shared/types/api'

export default defineEventHandler(event =>
  laravel<ListingPage>(event, '/listings', toApiQuery(parseSearchQuery(getQuery(event)))))
