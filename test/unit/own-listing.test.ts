import { describe, expect, it } from 'vitest'
import type { OwnListing } from '../../shared/types/agent'
import { archiveWarning, dayLabel, futureDay, momentLabel, listingFacts } from '../../app/utils/own-listing'

const listing = (changes: Partial<OwnListing>): OwnListing => ({
  id: 'a', type: 'rent', status: 'active', price: '95000.00', updated_at: '2026-12-04T10:00:00Z',
  photos: { required: 3, current: 8, processing: 0, to_fix: 0 }, ...changes,
}) as OwnListing

describe('the facts under an own listing', () => {
  it('says since when a live listing is online, on Douala’s calendar', () => {
    expect(listingFacts(listing({}))).toBe('À louer · 8 photos · en ligne depuis le 4 décembre')
    expect(listingFacts(listing({ type: 'sale', updated_at: '2026-12-04T23:30:00Z' }))).toBe('À vendre · 8 photos · en ligne depuis le 5 décembre')
  })

  it('says what a draft still needs, or that nothing is missing', () => {
    expect(listingFacts(listing({ status: 'draft', photos: { required: 3, current: 2, processing: 0, to_fix: 0 } }))).toBe('À louer · Il manque 1 photo pour publier')
    expect(listingFacts(listing({ status: 'draft' }))).toBe('À louer · 8 photos, toutes bonnes')
  })

  it('names how a finished listing ended', () => {
    expect(listingFacts(listing({ status: 'rented' }))).toBe('Louée')
    expect(listingFacts(listing({ status: 'sold', type: 'sale' }))).toBe('Vendue')
    expect(listingFacts(listing({ status: 'archived' }))).toBe('À louer · Archivée')
  })
})

describe('before archiving', () => {
  it('warns only when the listing could not go back online straight away', () => {
    expect(archiveWarning(2, 2)).toBe('Elle disparaît de la recherche. Vous pourrez la modifier, puis la publier de nouveau.')
    expect(archiveWarning(3, 2)).toBe('Elle disparaît de la recherche. Vous avez 3 annonces en ligne pour une limite de 2 : vous ne pourrez pas la republier tout de suite.')
    expect(archiveWarning(1, 0)).toContain('Vous avez 1 annonce en ligne pour une limite de 0')
    expect(archiveWarning(300, null)).not.toContain('limite')
  })
})

describe('dates', () => {
  it('drops an availability date that has passed, which Laravel would refuse', () => {
    const now = new Date('2026-12-25T23:30:00Z')
    expect(futureDay('2026-12-25T00:00:00Z', now)).toBe('')
    expect(futureDay('2026-12-26T00:00:00Z', now)).toBe('2026-12-26')
    expect(futureDay(null, now)).toBe('')
  })

  it('reads as a day, or as a moment', () => {
    expect(dayLabel('2026-12-12T10:00:00Z')).toBe('12 décembre')
    expect(dayLabel('2027-07-01')).toBe('1er juillet')
    expect(dayLabel('2027-07-11')).toBe('11 juillet')
    expect(momentLabel('2026-12-26T13:05:00Z')).toBe('26 décembre à 14:05')
  })
})
