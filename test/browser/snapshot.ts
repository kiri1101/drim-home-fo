import type { EmptyCase } from './empty-case'
import type { AmenityCategory, Listing, LocationNode, MapResponse, PropertyType } from '../../shared/types/api'

/** Written by global-setup.ts before every run, from the Laravel the build talks to. Git-ignored. */
export const SNAPSHOT_FILE = new URL('./.api-snapshot.json', import.meta.url)

export const ACCOUNT_FILE = new URL('./.account.json', import.meta.url)
export const AGENT_FILE = new URL('./.account-agent.json', import.meta.url)

export interface ApiSnapshot {
  tree: LocationNode[]
  propertyTypes: PropertyType[]
  amenities: AmenityCategory[]
  feeds: { rentP1: Listing[], rentP2: Listing[], saleP1: Listing[] }
  rentPins: MapResponse['data']
  /** Full listings, by id: the first of each feed, and the special cases below. */
  details: Record<string, Listing>
  /** `meta.total` of every counted search (searches.ts), keyed by `toApiQuery(countQuery(search))`. */
  totals: Record<string, number>
  emptyCase: EmptyCase
  rentLastPage: number
  /** A sale listing with exactly three photos. */
  threePhotoSaleId: string
  /** A listing whose agent has no trust score. */
  unscoredId: string
}
