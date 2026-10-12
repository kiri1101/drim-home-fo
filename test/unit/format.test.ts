import { describe, expect, it } from 'vitest'
import { formatAmount, formatArea, formatPinPrice, formatPrice, trustValue } from '../../shared/utils/format'

const NNBSP = ' ' // French thousands separator

describe('prices', () => {
  it('attaches /mois to rent and never to sale', () => {
    expect(formatPrice('120000.00', 'rent')).toEqual({ amount: `120${NNBSP}000`, unit: 'FCFA/mois' })
    expect(formatPrice('45000000.00', 'sale')).toEqual({ amount: `45${NNBSP}000${NNBSP}000`, unit: 'FCFA' })
  })

  it('formats map pins the French way', () => {
    expect(['120000', '95000', '18500000', '15000000', '1500', '950', '999999'].map(formatPinPrice))
      .toEqual(['120k', '95k', '18,5M', '15M', '1,5k', '950', '1M'])
  })

  it('groups thousands with a narrow no-break space', () => {
    expect(formatAmount(4285)).toBe(`4${NNBSP}285`)
  })
})

describe('trust and area', () => {
  it('shows trust as a whole number and nothing when there is no score', () => {
    expect([trustValue('61.37'), trustValue('92.50'), trustValue(null), trustValue(undefined), trustValue('abc')])
      .toEqual([61, 93, null, null, null])
  })

  it('shows area in whole square metres', () => {
    expect([formatArea('157.18'), formatArea(null), formatArea('0')]).toEqual(['157 m²', null, null])
  })
})
