import type { OwnListingAnswer } from '#shared/types/agent'

export default defineEventHandler(event => laravel<OwnListingAnswer>(event, `/my-listings/${uuidParam(event)}`, { account: true }))
