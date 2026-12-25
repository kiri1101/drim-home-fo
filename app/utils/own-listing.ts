import type { ListingStatus, OwnListing } from '#shared/types/agent'
import { formatCount } from '../../shared/utils/format'
import { photosCheck } from './publish-checks'

const timeZone = 'Africa/Douala'
const day = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone })
const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone })
const isoDay = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone })

export const dayLabel = (at: string): string => day.format(new Date(at))
export const momentLabel = (at: string): string => `${dayLabel(at)} à ${time.format(new Date(at))}`
export const today = (now: Date): string => isoDay.format(now)

export function futureDay(at: string | null, now: Date): string {
  const wanted = at?.slice(0, 10) ?? ''
  return wanted >= today(now) ? wanted : ''
}

export function listingFacts(listing: OwnListing): string {
  const market = listing.type === 'rent' ? 'À louer' : 'À vendre'
  const since = dayLabel(listing.updated_at)
  const facts: Record<ListingStatus, string[]> = {
    draft: [market, photosCheck(listing.photos).text],
    active: [market, formatCount(listing.photos.current, 'photo', 'photos'), `en ligne depuis le ${since}`],
    archived: [market, `Archivée le ${since}`],
    rented: [`Louée le ${since}`],
    sold: [`Vendue le ${since}`],
  }
  return facts[listing.status].join(' · ')
}

export function archiveWarning(active: number, limit: number | null): string {
  return limit !== null && active > limit
    ? `Elle disparaît de la recherche. Vous avez ${formatCount(active, 'annonce', 'annonces')} en ligne pour une limite de ${limit} : vous ne pourrez pas la republier tout de suite.`
    : 'Elle disparaît de la recherche. Vous pourrez la modifier, puis la publier de nouveau.'
}
