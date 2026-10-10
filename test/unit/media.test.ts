import { describe, expect, it } from 'vitest'
import type { Media } from '../../shared/types/api'
import { imageSources } from '../../shared/utils/media'

const media = (variants: Media['variants'], type: Media['type'] = 'image'): Media => ({
  id: 'm', type, url: null, mime_type: 'image/jpeg', size: 1, alt_text: 'Séjour', is_primary: true, order: 0, variants, width: 1600, height: 1200,
})

describe('imageSources', () => {
  it('builds width-ordered srcsets per format', () => {
    expect(imageSources(media({ '1600.webp': '/w/1600.webp', '400.webp': '/w/400.webp', '800.jpg': '/j/800.jpg', '400.jpg': '/j/400.jpg' }))).toEqual({
      webp: '/w/400.webp 400w, /w/1600.webp 1600w',
      fallback: '/j/400.jpg 400w, /j/800.jpg 800w',
      src: '/j/800.jpg',
    })
  })

  it('returns nothing for an empty variants array, a video or a missing photo', () => {
    expect([imageSources(media([])), imageSources(media({}, 'video')), imageSources(null)]).toEqual([null, null, null])
  })
})
