export default defineEventHandler(async (event) => {
  await laravel(event, '/auth/logout', { method: 'POST', account: true }).catch(() => undefined)
  await endAccountSession(event)
  return sendNoContent(event)
})
