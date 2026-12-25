import type { OwnListingAnswer } from '#shared/types/agent'

export default defineEventHandler(async (event) => {
  const answer = await laravel<OwnListingAnswer>(event, '/listings', { method: 'POST', body: pickFields(await readBody(event), ['property_id', ...LISTING_FIELDS]), account: true })
  setResponseStatus(event, 201)
  return { id: answer.data.id }
})
