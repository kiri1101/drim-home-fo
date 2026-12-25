import type { OwnListingPage } from '#shared/types/agent'

export default defineEventHandler((event) => {
  const { status, page, per_page: perPage } = getQuery(event)
  const query = new URLSearchParams()
  for (const wanted of [status ?? []].flat()) {
    query.append('status[]', String(wanted))
  }
  for (const [name, value] of Object.entries({ page, per_page: perPage })) {
    if (value !== undefined) {
      query.set(name, String(value))
    }
  }
  return laravel<OwnListingPage>(event, '/my-listings', { query: query.toString(), account: true })
})
