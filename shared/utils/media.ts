import type { Media } from '../types/api'

export interface ImageSources {
  webp: string | null
  fallback: string | null
  src: string | null
}

/**
 * Builds srcsets from the variants map. Widths come from the "{width}.{format}"
 * keys, so the browser picks the size the layout needs rather than one the
 * server guessed. Null when there is nothing servable — a video, an
 * unprocessed or concealed image — and the caller shows the placeholder.
 */
export function imageSources(media: Media | null | undefined): ImageSources | null {
  if (!media || media.type !== 'image' || Array.isArray(media.variants)) {
    return null
  }
  const byFormat = new Map<string, Array<[number, string]>>()
  for (const [key, url] of Object.entries(media.variants)) {
    const match = /^(\d+)\.(webp|jpg)$/.exec(key)
    if (match && match[2] !== undefined) {
      byFormat.set(match[2], [...(byFormat.get(match[2]) ?? []), [Number(match[1]), url]])
    }
  }
  const sorted = (format: string) => (byFormat.get(format) ?? []).sort((a, b) => a[0] - b[0])
  const srcset = (format: string) => sorted(format).map(([width, url]) => `${url} ${width}w`).join(', ') || null
  const jpg = sorted('jpg')
  const webp = sorted('webp')
  const src = jpg.find(([width]) => width >= 800)?.[1] ?? jpg.at(-1)?.[1] ?? webp.at(-1)?.[1] ?? null
  if (src === null) {
    return null
  }
  return { webp: srcset('webp'), fallback: srcset('jpg'), src }
}

export function imagesOf(media: Media[]): Media[] {
  return media.filter(item => item.type === 'image')
}
