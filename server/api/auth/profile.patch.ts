const FIELDS = ['first_name', 'last_name', 'phone', 'agency_name', 'zone_coverage', 'zone_proposals']

export default defineEventHandler(async (event) => {
  await laravel(event, '/profile', { method: 'PATCH', body: pickFields(await readBody(event), FIELDS), account: true })
  return accountAfterAction(event)
})
