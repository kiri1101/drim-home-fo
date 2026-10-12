import { describe, expect, it } from 'vitest'
import { fixturePath } from '../../server/utils/fixture-path'

describe('fixturePath', () => {
  it('treats a missing manifest as a bundling fault, not an uncaptured fixture', () => {
    expect(() => fixturePath(null, 'amenities')).toThrowError(expect.objectContaining({ statusCode: 500 }))
  })

  it('reports an uncaptured key as a 404 carrying the reason and the key', () => {
    try {
      fixturePath({ amenities: 'amenities.json' }, 'listings?type=rent')
      expect.unreachable()
    } catch (error) {
      expect(error).toMatchObject({ statusCode: 404, data: { reason: 'fixture-not-captured', key: 'listings?type=rent' } })
    }
  })

  it('returns the path of a captured key', () => {
    expect(fixturePath({ amenities: 'amenities.json' }, 'amenities')).toBe('amenities.json')
  })
})
