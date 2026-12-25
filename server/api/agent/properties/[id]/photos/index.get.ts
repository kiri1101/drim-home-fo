import type { OwnPhotos } from '#shared/types/agent'

export default defineEventHandler(event => laravel<OwnPhotos>(event, `/properties/${uuidParam(event)}/media`, { account: true }))
