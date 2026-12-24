const FIELDS = ['token', 'email', 'password', 'password_confirmation']

export default defineEventHandler(async (event) => {
  await laravel(event, '/auth/password/reset', { method: 'POST', body: pickFields(await readBody(event), FIELDS) })
  return sendNoContent(event)
})
