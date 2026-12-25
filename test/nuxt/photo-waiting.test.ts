import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import ListingTile from '~/components/ListingTile.vue'
import PhotoFrame from '~/components/PhotoFrame.vue'
import { makeListing, makeMedia } from './factories'

const WAITING = 'Photos bientôt disponibles'
const skeleton = '.photo__skeleton'

afterEach(() => {
  vi.useRealTimers()
})

describe('a photo that is loading', () => {
  it('shows a skeleton until the photo arrives', async () => {
    const frame = await mountSuspended(PhotoFrame, { props: { media: makeMedia() } })
    expect(frame.find(skeleton).exists()).toBe(true)
    expect(frame.text()).not.toContain(WAITING)

    await frame.find('img').trigger('load')

    expect(frame.find(skeleton).exists()).toBe(false)
    expect(frame.find('img').exists()).toBe(true)
  })

  it('stops waiting for a photo that cannot load', async () => {
    const frame = await mountSuspended(PhotoFrame, { props: { media: makeMedia() } })

    await frame.find('img').trigger('error')

    expect(frame.find(skeleton).exists()).toBe(false)
    expect(frame.find('img').exists()).toBe(false)
  })

  it('waits again when it is given another photo', async () => {
    const frame = await mountSuspended(PhotoFrame, { props: { media: makeMedia() } })
    await frame.find('img').trigger('load')

    await frame.setProps({ media: makeMedia({ id: '33333333-3333-4333-8333-333333333333' }) })

    expect(frame.find(skeleton).exists()).toBe(true)
  })

  it('does not move when no photo is coming', async () => {
    const frame = await mountSuspended(PhotoFrame, { props: { media: null } })
    expect(frame.find(skeleton).exists()).toBe(false)
  })
})

describe('a listing published a moment ago', () => {
  const waiting = (id: string, pending: number, arrived: number) => {
    const listing = makeListing({ mediaCount: arrived })
    return { ...listing, id, property: { ...listing.property, media_pending_count: pending } }
  }

  it('says its photos are coming, in the shape it will keep', async () => {
    const tile = await mountSuspended(ListingTile, { props: { listing: waiting('a', 7, 0) } })
    expect(tile.text()).toContain(WAITING)
    expect(tile.find(skeleton).exists()).toBe(true)
    expect(tile.find('.photo__count').exists()).toBe(false)
    expect(tile.find('.tile').classes()).toContain('tile--tall')
  })

  it('shows them by itself when they arrive, then stops asking', async () => {
    let asked = 0
    registerEndpoint('/api/listings/b', () => {
      asked++
      return { data: waiting('b', asked === 1 ? 4 : 0, asked === 1 ? 0 : 4) }
    })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const tile = await mountSuspended(ListingTile, { props: { listing: waiting('b', 4, 0) } })

    await vi.advanceTimersByTimeAsync(4_000)
    await vi.waitFor(() => expect(asked).toBe(1))
    expect(tile.text()).toContain(WAITING)

    await vi.advanceTimersByTimeAsync(30_000)
    await vi.waitFor(() => expect(tile.find('img').exists()).toBe(true))
    expect(tile.text()).not.toContain(WAITING)

    await vi.advanceTimersByTimeAsync(120_000)
    expect(asked).toBe(2)
  })

  it.each([
    ['whose photos are all there', () => waiting('c', 0, 4)],
    ['from a backend that does not count them yet', () => ({ ...makeListing(), id: 'c' })],
  ])('asks nothing for a listing %s', async (_, listing) => {
    let asked = 0
    registerEndpoint('/api/listings/c', () => {
      asked++
      return { data: waiting('c', 0, 4) }
    })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await mountSuspended(ListingTile, { props: { listing: listing() } })
    await vi.advanceTimersByTimeAsync(120_000)
    expect(asked).toBe(0)
  })
})
