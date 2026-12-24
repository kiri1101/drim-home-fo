const SESSION_ID = /^\d{1,18}$/

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? ''
  if (!SESSION_ID.test(id)) {
    throw createError({ statusCode: 404, statusMessage: 'Unknown session' })
  }
  await laravel(event, `/auth/sessions/${id}`, { method: 'DELETE', account: true })
  return sendNoContent(event)
})
