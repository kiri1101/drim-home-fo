import { describe, expect, it } from 'vitest'
import { isNotCaptured } from '../../app/utils/not-captured'

const body = { data: { reason: 'fixture-not-captured', key: 'k' } }

describe('isNotCaptured', () => {
  it('recognises the measured shape: a 404 whose data.data carries the reason', () => {
    expect(isNotCaptured({ statusCode: 404, data: body })).toBe(true)
  })

  it('is false for a 404 without the reason', () => {
    expect(isNotCaptured({ statusCode: 404, data: { data: { message: 'Not found' } } })).toBe(false)
    expect(isNotCaptured({ statusCode: 404 })).toBe(false)
  })

  it('is false for a 500 that carries the reason', () => {
    expect(isNotCaptured({ statusCode: 500, data: body })).toBe(false)
  })

  it('is false for null or a non-error', () => {
    expect(isNotCaptured(null)).toBe(false)
    expect(isNotCaptured(undefined)).toBe(false)
    expect(isNotCaptured('fixture-not-captured')).toBe(false)
  })
})
