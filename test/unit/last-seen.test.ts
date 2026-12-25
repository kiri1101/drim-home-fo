import { describe, expect, it } from 'vitest'
import { lastSeenLabel } from '../../shared/utils/last-seen'

const NOW = new Date('2026-12-25T12:00:00Z')

describe('when a session was last used', () => {
  it.each([
    ['2026-12-25T11:59:30Z', 'À l’instant'],
    ['2026-12-25T12:00:20Z', 'À l’instant'],
    ['2026-12-25T11:59:00Z', 'Il y a 1 minute'],
    ['2026-12-25T11:00:01Z', 'Il y a 59 minutes'],
    ['2026-12-25T11:00:00Z', 'Il y a 1 heure'],
    ['2026-12-24T12:00:01Z', 'Il y a 23 heures'],
    ['2026-12-23T12:00:00Z', 'Il y a 2 jours'],
    ['2026-12-18T12:00:01Z', 'Il y a 6 jours'],
    ['2026-12-04T12:00:00Z', 'Il y a 3 semaines'],
    [null, 'Jamais utilisée'],
    ['pas une date', 'Jamais utilisée'],
  ])('%s reads "%s"', (at, label) => {
    expect(lastSeenLabel(at, NOW)).toBe(label)
  })
})
