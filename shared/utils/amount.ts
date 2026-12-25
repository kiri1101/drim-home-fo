export const MAX_AMOUNT = 9_999_999_999

const GROUPED = /^\d{1,3}(?:[\s.]\d{3})+$/
const PLAIN = /^\d+$/

export function parseAmount(typed: string): number | null {
  const text = typed.trim()
  if (!PLAIN.test(text) && !GROUPED.test(text)) {
    return null
  }
  const amount = Number(text.replace(/[\s.]/g, ''))
  return amount <= MAX_AMOUNT ? amount : null
}

export function parseCount(typed: string, max: number): number | null | undefined {
  const text = typed.trim()
  if (text === '') {
    return null
  }
  return PLAIN.test(text) && Number(text) <= max ? Number(text) : undefined
}

const MAX_AREA = 99_999_999.99
const AREA = /^\d+(?:[.,]\d{1,2})?$/

export function parseArea(typed: string): number | null | undefined {
  const text = typed.replace(/m²\s*$/, '').replace(/\s/g, '')
  if (text === '') {
    return null
  }
  const area = AREA.test(text) ? Number(text.replace(',', '.')) : 0
  return area > 0 && area <= MAX_AREA ? area : undefined
}
