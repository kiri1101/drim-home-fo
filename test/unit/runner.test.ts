import { describe, expect, it } from 'vitest'

describe('unit runner', () => {
  it('runs TypeScript in a plain Node environment', () => {
    expect(typeof window).toBe('undefined')
  })
})
