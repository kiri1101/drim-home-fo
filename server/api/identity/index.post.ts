const FIELDS = ['document_type', 'document_number', 'document_file', 'document_back_file', 'selfie_file']
const FILES = 3

export default defineEventHandler(async (event) => {
  const { uploadTimeoutMs, public: { uploads } } = useRuntimeConfig(event)
  const body = await readUpload(event, FIELDS, FILES * megabytes(Number(uploads.documentMaxMb)))
  const { data } = await laravel<{ data: LaravelIdentityCheck }>(event, '/verification', { method: 'POST', body, account: true, timeoutMs: Number(uploadTimeoutMs) })
  setResponseStatus(event, 201)
  return { check: identityCheckFrom(data) }
})
