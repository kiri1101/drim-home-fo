/**
 * Phase B data source. Every server route asks for a fixture by the canonical
 * key the capture script recorded it under (shared/utils/search-query.ts). At
 * integration the routes proxy Laravel instead and this file is deleted.
 */
const MEDIA_ORIGIN = /^https?:\/\/[^/]+\/storage\/m\//

let manifest: Promise<Record<string, string> | null> | undefined

function loadManifest(): Promise<Record<string, string> | null> {
  manifest ??= useStorage('assets:fixtures').getItem<Record<string, string>>('manifest.json')
    .catch((error: unknown) => {
      manifest = undefined // a transient failure must not stick for the life of the process
      throw error
    })
  return manifest
}

export async function readFixture<T>(key: string): Promise<T> {
  const storage = useStorage('assets:fixtures')
  const file = fixturePath(await loadManifest(), key)
  const body = await storage.getItem<T>(file)
  if (body === null) {
    throw createError({ statusCode: 500, statusMessage: `Fixture file missing: ${file}` })
  }
  return localiseMedia(body)
}

/** Seeded media have no bytes; point their URLs at the placeholder route. */
export function localiseMedia<T>(value: T): T {
  if (typeof value === 'string') {
    return value.replace(MEDIA_ORIGIN, '/fixture-media/m/') as T
  }
  if (Array.isArray(value)) {
    return value.map(item => localiseMedia(item)) as T
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, localiseMedia(item)])) as T
  }
  return value
}
