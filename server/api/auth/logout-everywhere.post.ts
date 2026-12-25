export default defineEventHandler(async (event) => {
  await laravel(event, '/auth/logout-everywhere', { method: 'POST', account: true })
  await endAccountSession(event)
  return sendNoContent(event)
})
