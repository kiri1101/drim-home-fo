export default defineEventHandler(async (event) => {
  await laravel(event, '/auth/password/forgot', { method: 'POST', body: pickFields(await readBody(event), ['email']) })
  return sendNoContent(event)
})
