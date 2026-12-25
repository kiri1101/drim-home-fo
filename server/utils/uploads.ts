import { createError, type H3Event } from 'h3'

export const megabytes = (count: number): number => count * 1024 * 1024
const FORM_OVERHEAD = megabytes(1)

export async function readUpload(event: H3Event, allowed: readonly string[], maxFileBytes: number): Promise<FormData> {
  if (await accountToken(event) === null) {
    throw createError({ statusCode: 401, statusMessage: 'Signed out' })
  }
  const size = Number(getHeader(event, 'content-length'))
  if (!Number.isInteger(size) || size <= 0) {
    throw createError({ statusCode: 411, statusMessage: 'Length required' })
  }
  if (size > maxFileBytes + FORM_OVERHEAD) {
    throw createError({ statusCode: 413, statusMessage: 'Upload too large' })
  }
  const sent = await readFormData(event).catch(() => {
    throw createError({ statusCode: 400, statusMessage: 'Unreadable form' })
  })
  const kept = new FormData()
  for (const [name, value] of sent) {
    if (allowed.includes(name)) {
      kept.append(name, value)
    }
  }
  return kept
}
