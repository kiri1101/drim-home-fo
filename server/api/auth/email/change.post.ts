export default defineEventHandler(async (event) => {
  await laravel(event, '/auth/email/change', { method: 'POST', body: pickFields(await readBody(event), ['email', 'password']), account: true })
  return accountAfterAction(event)
})
