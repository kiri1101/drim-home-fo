import { describe, expect, it } from 'vitest'
import { tileVariant } from '../../app/utils/tile-ladder'

describe('the tile ladder (Phase A decision D5)', () => {
  it('is standard up to five photos, tall from six, and adds a strip from ten', () => {
    expect([0, 1, 3, 5, 6, 9, 10, 12].map(tileVariant))
      .toEqual(['standard', 'standard', 'standard', 'standard', 'tall', 'tall', 'strip', 'strip'])
  })
})
