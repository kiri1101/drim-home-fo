import type { DOMWrapper, VueWrapper } from '@vue/test-utils'
import { flushPromises } from '@vue/test-utils'
import type { AccountSnapshot } from '#shared/types/account'

export const AICHA: AccountSnapshot = { firstName: 'Aïcha', role: 'renter', emailConfirmed: false, publishing: null }

export function field(page: VueWrapper, label: string): DOMWrapper<HTMLInputElement> {
  const found = page.findAll('label').find(element => element.text().startsWith(label))
  const id = found?.attributes('for')
  if (id === undefined) {
    throw new Error(`No field labelled "${label}"`)
  }
  return page.find<HTMLInputElement>(`[id="${id}"]`)
}

export const hasField = (page: VueWrapper, label: string): boolean => page.findAll('label').some(element => element.text().startsWith(label))

export function errorOf(page: VueWrapper, label: string): string | undefined {
  const describedBy = field(page, label).attributes('aria-describedby')?.split(' ') ?? []
  return describedBy.map(id => page.find(`[id="${id}"].field__error`)).find(element => element.exists())?.text()
}

export async function submit(page: VueWrapper): Promise<void> {
  await page.get('form').trigger('submit')
  await flushPromises()
}

export function held(): { promise: Promise<void>, release: () => void } {
  let release = () => {}
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}
