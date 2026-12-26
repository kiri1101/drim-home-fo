import type { AmenityCategory, Listing, LocationNode, MarketType, PropertyType, PublicUser } from '../types/api'
import { formatAmount, formatArea, formatCount, plural } from './format'
import type { Relaxation, SearchQuery, SortDirection, SortField } from './search-query'

/** id → display name, for chips and sentences that only hold ids. */
export interface NameIndex {
  locations: Map<string, string>
  propertyTypes: Map<string, string>
  amenities: Map<string, string>
}

export function buildNameIndex(tree: LocationNode[], types: PropertyType[], categories: AmenityCategory[]): NameIndex {
  const locations = new Map<string, string>()
  const walk = (nodes: LocationNode[]): void => nodes.forEach((node) => {
    locations.set(node.id, node.name)
    walk(node.children ?? [])
  })
  walk(tree)
  return {
    locations,
    propertyTypes: new Map(types.map(type => [type.id, type.name])),
    amenities: new Map(categories.flatMap(category => category.amenities.map(amenity => [amenity.id, amenity.name] as const))),
  }
}

const NUMBER_WORDS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix']
const NBSP = ' '
export const quoted = (text: string): string => `«${NBSP}${text}${NBSP}»`

export function bedroomsLabel(min?: number, max?: number): string | null {
  const rooms = (n: number): string => `${n} ${plural(n, 'chambre', 'chambres')}`
  if (min === undefined && max === undefined) {
    return null
  }
  if (min === 0 && max === 0) {
    return 'studio'
  }
  if (min !== undefined && min === max) {
    return rooms(min)
  }
  if (max === undefined) {
    return `au moins ${rooms(min as number)}`
  }
  if (min === undefined) {
    return `jusqu’à ${rooms(max)}`
  }
  return `${min} à ${max} chambres`
}

export function priceLabel(query: SearchQuery, symbol = 'FCFA'): string | null {
  const perMonth = query.type === 'rent' ? ' par mois' : ''
  const { min_price: min, max_price: max } = query
  if (min !== undefined && max !== undefined) {
    return `de ${formatAmount(min)} à ${formatAmount(max)} ${symbol}${perMonth}`
  }
  if (max !== undefined) {
    return `moins de ${formatAmount(max)} ${symbol}${perMonth}`
  }
  if (min !== undefined) {
    return `plus de ${formatAmount(min)} ${symbol}${perMonth}`
  }
  return null
}

export function priceChipLabel(query: SearchQuery): string {
  const { min_price: min, max_price: max } = query
  if (min !== undefined && max !== undefined) {
    return `${formatAmount(min)} – ${formatAmount(max)}`
  }
  if (max !== undefined) {
    return `Moins de ${formatAmount(max)}`
  }
  if (min !== undefined) {
    return `Plus de ${formatAmount(min)}`
  }
  return 'Prix'
}

/** Every active criterion, in reading order. Location counts here; it does not on the filter badge. */
export function criteriaOf(query: SearchQuery, names: NameIndex): string[] {
  const out: string[] = []
  if (query.property_type_id !== undefined) {
    out.push(names.propertyTypes.get(query.property_type_id) ?? 'ce type de bien')
  }
  const rooms = bedroomsLabel(query.min_bedrooms, query.max_bedrooms)
  if (rooms !== null) {
    out.push(rooms)
  }
  if (query.is_furnished !== undefined) {
    out.push(query.is_furnished ? 'meublé' : 'non meublé')
  }
  for (const id of query.amenity_ids ?? []) {
    out.push(`avec ${names.amenities.get(id) ?? 'cet équipement'}`)
  }
  if (query.location_id !== undefined) {
    out.push(names.locations.get(query.location_id) ?? 'ce quartier')
  }
  const price = priceLabel(query)
  if (price !== null) {
    out.push(price)
  }
  return out
}

export function describeSearch(query: SearchQuery, names: NameIndex): string {
  const criteria = criteriaOf(query, names)
  if (criteria.length === 0) {
    return query.type === 'rent'
      ? 'Aucun logement n’est proposé à la location pour le moment.'
      : 'Aucun bien n’est proposé à la vente pour le moment.'
  }
  const closing = criteria.length === 1
    ? 'Aucune annonce ne correspond à ce critère aujourd’hui.'
    : `Aucune annonce ne réunit ces ${NUMBER_WORDS[criteria.length] ?? criteria.length} critères aujourd’hui.`
  return `Vous cherchez : ${criteria.join(' · ')}. ${closing}`
}

export function relaxationLabel(relaxation: Relaxation, query: SearchQuery, names: NameIndex): string {
  switch (relaxation.kind) {
    case 'property_type':
      return 'Tous les types de bien'
    case 'bedrooms':
      return `Sans ${quoted(bedroomsLabel(query.min_bedrooms, query.max_bedrooms) ?? 'chambres')}`
    case 'furnished':
      return `Sans ${quoted(query.is_furnished ? 'meublé' : 'non meublé')}`
    case 'price':
      return relaxation.query.max_price !== undefined
        ? `Jusqu’à ${formatAmount(relaxation.query.max_price)} FCFA`
        : 'Sans prix minimum'
    case 'amenity':
      return relaxation.amenityId === undefined
        ? 'Sans les équipements choisis'
        : `Sans ${quoted(names.amenities.get(relaxation.amenityId) ?? 'cet équipement')}`
  }
}

export function resultHeading(total: number, type: MarketType): string {
  return type === 'rent'
    ? formatCount(total, 'logement', 'logements')
    : `${formatCount(total, 'bien', 'biens')} à vendre`
}

const longDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Douala' })
const isoDay = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Africa/Douala' })

/** Dates are compared as Douala calendar days; `now` is a parameter so tests stay deterministic. */
export function availabilityLabel(availableFrom: string | null, now: Date): string {
  if (availableFrom === null || availableFrom.slice(0, 10) <= isoDay.format(now)) {
    return 'Disponible immédiatement'
  }
  return `Disponible à partir du ${longDate.format(new Date(`${availableFrom.slice(0, 10)}T12:00:00Z`))}`
}

export function listingSummary(listing: Listing): string {
  const { bedrooms, size, location, property_type: propertyType } = listing.property
  const kind = bedrooms > 0 ? `${bedrooms} ${plural(bedrooms, 'chambre', 'chambres')}` : propertyType.name
  return [kind, formatArea(size), location.name].filter(Boolean).join(' · ')
}

export function agentDisplayName(user: PublicUser): string {
  return `${user.first_name} ${user.last_name.charAt(0)}.`
}

export function photoCountLabel(count: number): string {
  return `${count} ${plural(count, 'photo', 'photos')}`
}

export const SORT_CHOICES: ReadonlyArray<{ value: string, label: string, sort_by: SortField, sort_direction: SortDirection }> = [
  { value: 'created_at:desc', label: 'Plus récentes', sort_by: 'created_at', sort_direction: 'desc' },
  { value: 'price:asc', label: 'Prix croissant', sort_by: 'price', sort_direction: 'asc' },
  { value: 'price:desc', label: 'Prix décroissant', sort_by: 'price', sort_direction: 'desc' },
]

export function sortLabel(query: SearchQuery): string {
  const by = query.sort_by ?? 'created_at'
  const direction = query.sort_direction ?? 'desc'
  return SORT_CHOICES.find(choice => choice.sort_by === by && choice.sort_direction === direction)?.label ?? 'Plus récentes'
}
