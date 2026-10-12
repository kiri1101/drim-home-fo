import { describe, expect, it } from 'vitest'
import { bestRelaxations, type Suggestion } from '../../app/utils/search-ui'

const suggestion = (label: string, count: number): Suggestion => ({ label, count, to: { query: {} } })

describe('bestRelaxations', () => {
  it('drops an alternative that gives nothing', () => {
    expect(bestRelaxations([suggestion('a', 0), suggestion('b', 4)]).map(item => item.label)).toEqual(['b'])
  })

  it('offers the biggest gains first', () => {
    expect(bestRelaxations([suggestion('a', 3), suggestion('b', 9), suggestion('c', 5)], 3).map(item => item.count)).toEqual([9, 5, 3])
  })

  it('keeps two by default', () => {
    expect(bestRelaxations([suggestion('a', 9), suggestion('b', 5), suggestion('c', 3)]).map(item => item.count)).toEqual([9, 5])
  })

  it('keeps the best two, wherever they are', () => {
    expect(bestRelaxations([suggestion('a', 3), suggestion('b', 9), suggestion('c', 5)]).map(item => item.count)).toEqual([9, 5])
  })

  it('keeps the input order for a tie', () => {
    expect(bestRelaxations([suggestion('first', 5), suggestion('second', 5), suggestion('third', 5)], 3).map(item => item.label)).toEqual(['first', 'second', 'third'])
  })

  it('returns nothing when every alternative is empty', () => {
    expect(bestRelaxations([suggestion('a', 0), suggestion('b', 0)])).toEqual([])
  })
})
