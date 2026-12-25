import { describe, expect, it, vi } from 'vitest'
import { createPhotoQueue } from '../../app/utils/photo-queue'

const file = (name: string, type = 'image/jpeg') => new File(['x'], name, { type })
const refused = Object.assign(new Error('x'), { statusCode: 503 })
const tooMany = new Error('429')

function controlled() {
  const calls: { file: File, progress: (share: number) => void, signal: AbortSignal, done: () => void, fail: (error: unknown) => void }[] = []
  const send = vi.fn((sent: File, progress: (share: number) => void, signal: AbortSignal) => new Promise<void>((done, fail) => {
    calls.push({ file: sent, progress, signal, done, fail })
  }))
  const sent = vi.fn(async () => {})
  return { calls, send, sent, queue: createPhotoQueue({ send, sent, explain: () => 'Le service est indisponible.', pause: error => error === tooMany ? 30 : undefined, maxMb: 5 }) }
}
const settle = () => vi.waitFor(() => Promise.resolve())
const states = (queue: ReturnType<typeof createPhotoQueue>) => queue.items.value.map(item => [item.name, item.state])

describe('the photo queue', () => {
  it('sends one photo at a time, in order, and drops each one that arrived', async () => {
    const { calls, queue, sent } = controlled()
    queue.add([file('a.jpg'), file('b.jpg')])
    expect(states(queue)).toEqual([['a.jpg', 'sending'], ['b.jpg', 'waiting']])
    expect(calls).toHaveLength(1)
    calls[0]!.done()
    await vi.waitFor(() => expect(calls).toHaveLength(2))

    expect(states(queue)).toEqual([['b.jpg', 'sending']])
    expect(sent).toHaveBeenCalledTimes(1)
    calls[1]!.done()
    await vi.waitFor(() => expect(queue.busy.value).toBe(false))
    expect(queue.items.value).toEqual([])
  })

  it('goes on after a failure, and sends again only the photo that failed', async () => {
    const { calls, queue } = controlled()
    queue.add([file('a.jpg'), file('b.jpg')])
    calls[0]!.fail(refused)
    await vi.waitFor(() => expect(calls).toHaveLength(2))
    calls[1]!.done()
    await vi.waitFor(() => expect(queue.busy.value).toBe(false))
    expect(states(queue)).toEqual([['a.jpg', 'failed']])
    expect(queue.items.value[0]!.reason).toBe('Le service est indisponible.')

    queue.retry(queue.items.value[0]!.key)
    await vi.waitFor(() => expect(calls).toHaveLength(3))
    expect(calls[2]!.file.name).toBe('a.jpg')
    expect(queue.items.value[0]).toMatchObject({ state: 'sending', progress: 0, reason: null })
  })

  it('waits as long as asked when too many were sent, then goes on without losing a photo', async () => {
    vi.useFakeTimers()
    try {
      const { calls, queue } = controlled()
      queue.add([file('a.jpg'), file('b.jpg')])
      calls[0]!.fail(tooMany)
      await vi.advanceTimersByTimeAsync(29_000)
      expect(states(queue)).toEqual([['a.jpg', 'waiting'], ['b.jpg', 'waiting']])
      expect(calls).toHaveLength(1)
      await vi.advanceTimersByTimeAsync(1_000)
      expect(calls.map(call => call.file.name)).toEqual(['a.jpg', 'a.jpg'])
      queue.stop()
      calls[1]!.fail(tooMany)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(calls).toHaveLength(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows the progress of the photo being sent', async () => {
    const { calls, queue } = controlled()
    queue.add([file('a.jpg'), file('b.jpg')])
    calls[0]!.progress(0.6)

    expect(queue.items.value.map(item => item.progress)).toEqual([0.6, 0])
  })

  it('never sends a file we cannot read, and offers no retry for it', async () => {
    const { calls, queue } = controlled()
    queue.add([file('a.heic', 'image/heic'), file('b.jpg')])

    expect(states(queue)).toEqual([['a.heic', 'refused'], ['b.jpg', 'sending']])
    queue.retry(queue.items.value[0]!.key)
    expect(queue.items.value[0]!.state).toBe('refused')
    expect(calls.map(call => call.file.name)).toEqual(['b.jpg'])
  })

  it('stops everything when the page goes away', async () => {
    const { calls, queue } = controlled()
    queue.add([file('a.jpg'), file('b.jpg')])
    queue.stop()
    expect(calls[0]!.signal.aborted).toBe(true)
    calls[0]!.fail(new Error('aborted'))
    await settle()

    expect(calls).toHaveLength(1)
  })

  it('keeps sending when refreshing the list fails', async () => {
    const { calls, queue, sent } = controlled()
    sent.mockRejectedValue(refused)
    queue.add([file('a.jpg'), file('b.jpg')])
    calls[0]!.done()
    await vi.waitFor(() => expect(calls).toHaveLength(2))

    expect(states(queue)).toEqual([['b.jpg', 'sending']])
  })
})
