import { createError } from 'h3'

/**
 * Where a fixture lives, or the error that explains why it cannot be served.
 * A missing manifest is a bundling fault (500), never "not captured" — telling
 * the two apart sends whoever reads the error to the right place.
 */
export function fixturePath(manifest: Record<string, string> | null, key: string): string {
  if (manifest === null) {
    throw createError({ statusCode: 500, statusMessage: 'Fixture manifest missing — check nitro.serverAssets' })
  }
  const file = manifest[key]
  if (file === undefined) {
    throw createError({ statusCode: 404, statusMessage: 'Fixture not captured', data: { reason: 'fixture-not-captured', key } })
  }
  return file
}
