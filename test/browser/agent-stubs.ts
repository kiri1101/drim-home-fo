import type { BrowserContext, Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { UserPayload } from '../../shared/types/account'
import type { IdentityCheck, LastPlanEnd, ListingStatus, OwnListing, OwnListingPage, OwnPhoto, OwnPhotos, OwnProperty, PhotoProblem, PlanEnd } from '../../shared/types/agent'
import { makePhoto } from '../images'
import { snapshotFrom } from '../../shared/utils/account'
import { ACCOUNT_FILE, AGENT_FILE } from './snapshot'
import { snapshot } from './support'
import { neighbourhoods } from '../../shared/utils/search-query'

const DEVICES = [
  { id: 1, name: 'Chrome · Android', last_used_at: '2026-12-25T00:00:00Z', is_current: true },
  { id: 2, name: 'Un navigateur au nom vraiment très long pour un téléphone · Windows', last_used_at: '2026-12-01T00:00:00Z', is_current: false },
]

export async function signInAs(page: Page, user: UserPayload): Promise<void> {
  const { cookies } = JSON.parse(readFileSync(user.publishing ? AGENT_FILE : ACCOUNT_FILE, 'utf8')) as { cookies: Parameters<BrowserContext['addCookies']>[0] }
  await page.context().addCookies(cookies)
  await page.route('**/api/auth/account', route => route.fulfill({ json: { account: snapshotFrom(user), user } }))
  await page.route('**/api/auth/sessions', route => route.fulfill({ json: { sessions: DEVICES } }))
}

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const LONG = 'Appartement de quatre chambres avec dépendance et anticonstitutionnellementgrandjardin à Bonamoussadi'
const AT = '2026-12-04T10:00:00Z'

const photo = (n: number, problem: PhotoProblem | null = null, duplicateOf: string | null = null): OwnPhoto => ({
  id: uuid(100 + n), type: 'image', url: problem === 'processing' ? 'http://localhost:8000/unprocessed.jpg' : null, mime_type: 'image/webp', size: 1000, alt_text: null, is_primary: n === 1, order: n, variants: [], width: 1000, height: 750, problem, duplicate_of: duplicateOf,
})
export const PHOTOS = [photo(1), photo(2), photo(3, 'too_blurred'), photo(4, 'duplicate', uuid(103)), photo(5, 'processing')]

const property = (n: number, title: string): OwnProperty => ({
  id: uuid(n), title, description: 'Deuxième étage, lumineux.', bedrooms: 2, bathrooms: 1, toilets: 2, size: '60.00', is_furnished: false,
  property_type: snapshot.propertyTypes[0]!,
  location: { id: neighbourhoods(snapshot.tree)[0]!.id, type: 'neighborhood', type_label: 'Quartier', name: 'Makepe', lat: null, long: null },
  amenities: snapshot.amenities.flatMap(category => category.amenities).slice(0, 3), media: [photo(1)], created_at: AT, updated_at: AT,
})

const money = { currency: { iso_code: 'XAF', symbol: 'FCFA', decimal_places: 0 }, country: { iso_code: 'CM', name: 'Cameroun' } }
export const listing = (n: number, status: ListingStatus, changes: Partial<OwnListing> = {}): OwnListing => ({
  id: uuid(200 + n), type: 'rent', type_label: 'À louer', price: '120000.00', visit_fee: '2000.00', ...money, status, status_label: '', available_from: null,
  property: property(n, n === 1 ? LONG : `Studio ${n} à Akwa`), photos: { required: 3, current: 8, processing: 0, to_fix: 0 }, is_kept: false, saves_count: 0, visit_requests_count: 0, created_at: AT, updated_at: AT, ...changes,
})

export const DRAFT = listing(1, 'draft', { type: 'sale', price: '9999999999.00' })
export const LIVE = listing(2, 'active')
export const PROPERTY_ID = DRAFT.property.id
export const VERIFIED_AGENT: UserPayload = { id: 'agent', first_name: 'Jean', last_name: 'Mbarga', email: 'jean@example.test', phone: null, email_verified_at: AT, pending_email: null, roles: ['agent'], publishing: { enabled: true, status: 'enabled' } }
const SHORT_OF_PHOTOS = listing(3, 'draft', { photos: { required: 3, current: 2, processing: 0, to_fix: 0 } })
const ALL = [DRAFT, LIVE, SHORT_OF_PHOTOS, listing(4, 'archived'), listing(5, 'rented')]

export interface AgentWorld { identity?: IdentityCheck | null, limit?: number | null, nothing?: boolean, listings?: OwnListing[], end?: PlanEnd | null, last?: LastPlanEnd | null }

export const END: PlanEnd = { kind: 'promotion', name: 'Offre de lancement', last_day: '2027-06-30', online_until: '2027-07-07', comes_down_on: '2027-07-08', has_ended: false, is_near: true, keep_limit: 2, kept_count: 0 }
export const LAST: LastPlanEnd = { kind: 'promotion', name: 'Offre de lancement', came_down_on: '2027-07-08', kept_count: 2, drafted_count: 2 }
export const FOUR = [listing(2, 'active', { saves_count: 9, visit_requests_count: 2 }), listing(3, 'active', { saves_count: 3, visit_requests_count: 1 }), listing(1, 'active', { saves_count: 14, visit_requests_count: 5 }), listing(4, 'active', { saves_count: 9, visit_requests_count: 6 })]

export async function stubAgentArea(page: Page, { identity = null, limit = 2, nothing = false, listings = ALL, end = null, last = null }: AgentWorld = {}): Promise<void> {
  const known = nothing ? [] : listings
  const count = (status: ListingStatus) => known.filter(item => item.status === status).length
  await page.route('**/api/identity', route => route.fulfill({ json: { check: identity } }))
  await page.route('**/api/agent/**', (route) => {
    const { pathname, searchParams } = new URL(route.request().url())
    const [kind, id, part] = pathname.replace('/api/agent/', '').split('/')
    if (kind === 'photos') {
      return route.fulfill({ contentType: 'image/png', body: makePhoto(Number(id!.slice(-3)), 400, 300) })
    }
    if (kind === 'properties') {
      if (part === 'photos') {
        return route.request().method() === 'POST'
          ? route.fulfill({ status: 503, json: { statusCode: 503 } })
          : route.fulfill({ json: { data: PHOTOS, meta: { required: 3, current: 5, processing: 1, to_fix: 2 } } satisfies OwnPhotos })
      }
      return route.fulfill({ json: id ? { data: DRAFT.property } : { data: nothing ? [] : [DRAFT.property, LIVE.property] } })
    }
    if (id) {
      return route.fulfill({ json: { data: known.find(item => item.id === id) } })
    }
    const wanted = searchParams.getAll('status')
    const found = known.filter(item => wanted.length === 0 || wanted.includes(item.status))
    return route.fulfill({ json: {
      data: found,
      meta: {
        current_page: 1, from: 1, last_page: 1, path: '', per_page: 20, to: found.length, total: found.length, active_limit: limit, plan_end: end, last_plan_end: last,
        counts: { draft: count('draft'), active: count('active'), rented: count('rented'), sold: count('sold'), archived: count('archived') },
      },
    } satisfies OwnListingPage })
  })
}
