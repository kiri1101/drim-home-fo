export default defineEventHandler(async (event) => {
  await laravel(event, '/auth/email/resend', { method: 'POST', account: true })
  return accountAfterAction(event)
})
