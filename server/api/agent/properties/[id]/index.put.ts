import type { OwnPropertyAnswer } from '#shared/types/agent'

export default defineEventHandler(async event =>
  laravel<OwnPropertyAnswer>(event, `/properties/${uuidParam(event)}`, { method: 'PUT', body: pickFields(await readBody(event), PROPERTY_FIELDS), account: true }))
