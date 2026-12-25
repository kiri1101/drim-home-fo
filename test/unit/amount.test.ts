import { describe, expect, it } from 'vitest'
import { MAX_AMOUNT, parseAmount, parseCount } from '../../shared/utils/amount'

describe('parseAmount', () => {
  it.each([
    ['120000', 120_000],
    [' 120 000 ', 120_000],
    ['120\u202F000', 120_000],
    ['45\u00A0000\u00A0000', 45_000_000],
    ['120.000', 120_000],
    ['45.000.000', 45_000_000],
    ['0', 0],
    [String(MAX_AMOUNT), MAX_AMOUNT],
  ])('reads %j', (typed, amount) => {
    expect(parseAmount(typed)).toBe(amount)
  })

  it.each(['', '  ', '120.5', '1.20', '120,000', '12 00', '120k', '-5', '1e6', '0x10', String(MAX_AMOUNT + 1)])('refuses %j', (typed) => {
    expect(parseAmount(typed)).toBeNull()
  })
})

describe('parseCount', () => {
  it.each([['2', 50, 2], [' 0 ', 50, 0], ['50', 50, 50]])('reads %j', (typed, max, count) => {
    expect(parseCount(typed, max)).toBe(count)
  })

  it.each([['51', 50], ['1.5', 50], ['deux', 50], ['-1', 50]])('refuses %j', (typed, max) => {
    expect(parseCount(typed, max)).toBeUndefined()
  })

  it('reads an empty field as unknown', () => {
    expect(parseCount('', 50)).toBeNull()
  })
})
