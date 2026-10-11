import type { MarketType } from '../types/api'

const amountFormatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const decimalFormatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })

/** "120 000", grouped with the narrow no-break space French typography uses. */
export function formatAmount(value: number | string): string {
  return amountFormatter.format(Number(value))
}

export interface FormattedPrice { amount: string, unit: string }

/**
 * Decides the unit of every listing price. One tile component renders both
 * markets, so this is where `/mois` could wrongly reach a sale price. Other
 * amounts are not routed through here. The words "par mois" in a label are
 * chosen from the market type in `labels.ts` and the filter sheet, not here;
 * `test/unit/labels.test.ts` guards them until a captured sale screen shows them.
 */
export function formatPrice(value: number | string, type: MarketType, symbol = 'FCFA'): FormattedPrice {
  return { amount: formatAmount(value), unit: type === 'rent' ? `${symbol}/mois` : symbol }
}

/** Map pins: "120k", "18,5M". Rounds before choosing the unit, so 999 999 reads "1M", not "1 000k". */
export function formatPinPrice(value: number | string): string {
  const price = Number(value)
  const thousands = Math.round(price / 100) / 10
  if (thousands >= 1000) {
    return `${decimalFormatter.format(Math.round(price / 100_000) / 10)}M`
  }
  if (price >= 1000) {
    return `${decimalFormatter.format(thousands)}k`
  }
  return amountFormatter.format(price)
}

/** Trust is stored with two decimals and shown whole. Null means "no score yet" — never zero. */
export function trustValue(score: string | null | undefined): number | null {
  if (score === null || score === undefined) {
    return null
  }
  const value = Number(score)
  return Number.isFinite(value) ? Math.round(value) : null
}

export function formatArea(size: string | null): string | null {
  const value = Number(size)
  return size !== null && Number.isFinite(value) && value > 0 ? `${formatAmount(Math.round(value))} m²` : null
}

/** French takes the singular for 0 and 1. */
export function plural(count: number, one: string, many: string): string {
  return count >= 2 ? many : one
}

export function formatCount(count: number, one: string, many: string): string {
  return `${formatAmount(count)} ${plural(count, one, many)}`
}
