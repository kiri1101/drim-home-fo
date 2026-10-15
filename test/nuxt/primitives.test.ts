import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import BaseButton from '~/components/BaseButton.vue'
import BaseChip from '~/components/BaseChip.vue'
import SegmentedControl from '~/components/SegmentedControl.vue'

describe('BaseButton', () => {
  it('renders a real link when it navigates, so it works without JavaScript', async () => {
    const button = await mountSuspended(BaseButton, { props: { to: '/recherche' }, slots: { default: () => 'Explorer' } })
    expect(button.element.tagName).toBe('A')
    expect(button.attributes('href')).toBe('/recherche')
  })

  it('renders a button of the requested type otherwise', async () => {
    const button = await mountSuspended(BaseButton, { props: { type: 'submit', variant: 'primary' }, slots: { default: () => 'Rechercher' } })
    expect(button.element.tagName).toBe('BUTTON')
    expect(button.attributes('type')).toBe('submit')
    expect(button.classes()).toContain('btn--primary')
  })
})

describe('BaseChip', () => {
  it('reports its pressed state when it is a toggle', async () => {
    const chip = await mountSuspended(BaseChip, { props: { active: true, toggle: true }, slots: { default: () => 'Meublé' } })
    expect(chip.attributes('aria-pressed')).toBe('true')
    expect(chip.classes()).toContain('chip--on')
  })

  it('renders as a plain label when it is not interactive', async () => {
    const chip = await mountSuspended(BaseChip, { props: { as: 'span' }, slots: { default: () => 'Parking' } })
    expect(chip.element.tagName).toBe('SPAN')
  })
})

describe('SegmentedControl', () => {
  const options = [{ value: 'rent', label: 'Louer' }, { value: 'sale', label: 'Acheter' }]

  it('is a labelled group of toggle buttons, with the chosen one pressed', async () => {
    const control = await mountSuspended(SegmentedControl, { props: { modelValue: 'rent', legend: 'Type d’annonce', options } })
    expect(control.attributes('role')).toBe('group')
    expect(control.attributes('aria-label')).toBe('Type d’annonce')
    const buttons = control.findAll('button')
    expect(buttons.map(b => b.text())).toEqual(['Louer', 'Acheter'])
    expect(buttons.map(b => b.attributes('aria-pressed'))).toEqual(['true', 'false'])
  })

  it('emits the chosen value', async () => {
    const control = await mountSuspended(SegmentedControl, { props: { modelValue: 'rent', legend: 'Type d’annonce', options } })
    await control.findAll('button')[1]!.trigger('click')
    expect(control.emitted('update:modelValue')?.at(-1)).toEqual(['sale'])
  })

  it('cannot be emptied: pressing the chosen option changes nothing', async () => {
    const control = await mountSuspended(SegmentedControl, { props: { modelValue: 'rent', legend: 'Type d’annonce', options } })
    await control.findAll('button')[0]!.trigger('click')
    expect(control.emitted('update:modelValue')).toBeUndefined()
  })
})
