import type { Listing, ListingPage, LocationNode } from '../../shared/types/api'

export interface EmptyCase {
  locationId: string
  bedrooms: number
  maxPrice: number
  looserPrice: number
  withHomes: [string, string]
  withoutHomes: string
}

type Get = <T>(path: string) => Promise<T>

const PRICES = [[60000, 90000], [80000, 120000], [100000, 150000], [120000, 180000], [140000, 210000]] as const
const BEDROOMS = [1, 2, 3]

function kilometres(a: LocationNode, b: LocationNode): number {
  const rad = Math.PI / 180
  const [latA, latB, lngA, lngB] = [Number(a.lat) * rad, Number(b.lat) * rad, Number(a.lng) * rad, Number(b.lng) * rad]
  const chord = Math.sin((latB - latA) / 2) ** 2 + Math.cos(latA) * Math.cos(latB) * Math.sin((lngB - lngA) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(chord))
}

async function furnishedRentals(get: Get): Promise<Listing[]> {
  const page = (n: number) => get<ListingPage>(`/listings?type=rent&is_furnished=1&max_price=${PRICES.at(-1)![1]}&per_page=50&page=${n}`)
  const first = await page(1)
  const others = await Promise.all(Array.from({ length: first.meta.last_page - 1 }, (_, i) => page(i + 2)))
  return [first, ...others].flatMap(({ data }) => data)
}

export async function findEmptyCase(get: Get, neighbourhoods: LocationNode[]): Promise<EmptyCase> {
  const rentals = await furnishedRentals(get)
  const homes = (place: LocationNode, maxPrice: number, bedrooms?: number): number => rentals.filter(({ price, property }) =>
    property.location.id === place.id && Number(price) <= maxPrice && (bedrooms === undefined || property.bedrooms === bedrooms)).length
  const places = neighbourhoods.filter(place => place.listing_count > 0 && place.lat !== null && place.lng !== null)

  for (const [maxPrice, looserPrice] of PRICES) {
    for (const bedrooms of BEDROOMS) {
      for (const place of places) {
        const looser = homes(place, looserPrice, bedrooms)
        if (looser === 0 || homes(place, maxPrice, bedrooms) > 0) {
          continue
        }
        const nearest = places.filter(other => other !== place).sort((a, b) => kilometres(place, a) - kilometres(place, b)).slice(0, 3)
        const [first, second, third] = nearest.filter(other => homes(other, maxPrice, bedrooms) > 0)
        const without = nearest.find(other => homes(other, maxPrice, bedrooms) === 0)
        if (first && second && !third && without && looser > homes(place, maxPrice)) {
          return { locationId: place.id, bedrooms, maxPrice, looserPrice, withHomes: [first.name, second.name], withoutHomes: without.name }
        }
      }
    }
  }
  throw new Error('Snapshot: no furnished rental search is empty while a higher price and exactly two of the three nearest neighbourhoods have homes. The empty-state specs need one; check the demo seed.')
}
