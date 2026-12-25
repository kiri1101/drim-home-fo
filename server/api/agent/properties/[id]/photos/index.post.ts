export default defineEventHandler(async (event) => {
  const id = uuidParam(event)
  const { uploadTimeoutMs, public: { uploads } } = useRuntimeConfig(event)
  const body = await readUpload(event, ['files[]'], megabytes(Number(uploads.photoMaxMb)))
  await laravel(event, `/properties/${id}/media`, { method: 'POST', body, account: true, timeoutMs: Number(uploadTimeoutMs) })
  return sendNoContent(event)
})
