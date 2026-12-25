import type { OwnPropertyAnswer } from '#shared/types/agent'

export default defineEventHandler(event => laravel<OwnPropertyAnswer>(event, `/properties/${uuidParam(event)}`, { account: true }))
