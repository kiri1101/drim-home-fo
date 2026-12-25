import type { OwnPropertyAnswer } from '#shared/types/agent'

export default defineEventHandler(async (event) => {
  const answer = await laravel<OwnPropertyAnswer>(event, '/properties', { method: 'POST', body: pickFields(await readBody(event), PROPERTY_FIELDS), account: true })
  setResponseStatus(event, 201)
  return answer
})
