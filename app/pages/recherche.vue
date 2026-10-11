<script setup lang="ts">
import type { ListingPage, MapResponse, MarketType } from '#shared/types/api'
import type { SearchQuery } from '#shared/utils/search-query'
import type { FilterGroup, Suggestion } from '~/utils/search-ui'

/**
 * Four of the six approved screens are this one page: renting, buying, the
 * filter sheet (UI state) and the empty state (a data state). The URL is the
 * whole search, so it is shareable, back-button correct and rendered on the
 * server, and every change is a fresh query rather than a stale client filter.
 */
const route = useRoute()
const query = computed(() => parseSearchQuery(route.query))

const reference = await useReferenceData()
const { data: page, error } = await useFetch<ListingPage>('/api/listings', {
  query: computed(() => toFetchQuery({ ...query.value, per_page: FEED_PER_PAGE })),
})

const notCaptured = computed(() => error.value?.statusCode === 404 && (error.value.data as { data?: { reason?: string } } | undefined)?.data?.reason === 'fixture-not-captured')
const total = computed(() => page.value?.meta.total ?? 0)
const isEmpty = computed(() => page.value !== null && page.value !== undefined && total.value === 0)
const heading = computed(() => resultHeading(total.value, query.value.type))
const place = computed(() => query.value.location_id === undefined ? 'Tout Douala' : (reference.names.value.locations.get(query.value.location_id) ?? 'Douala'))

useSeoMeta({ title: () => `${heading.value} · ${place.value} · DrymHome` })

async function countOf(search: SearchQuery): Promise<number> {
  try {
    return (await $fetch<ListingPage>('/api/listings', { query: toFetchQuery(search) })).meta.total
  } catch {
    return 0
  }
}

/**
 * The empty state's alternatives, each with the count it would give.
 *
 * The key carries the result total on purpose. On a client navigation the
 * query (so the key) changes at once, but the listing page for it arrives
 * later; keyed on the query alone, the handler would run against the previous
 * page, see "not empty", and cache `null` for the new query for good.
 */
const { data: suggestions } = await useAsyncData(() => `empty:${toApiQuery(query.value)}:${page.value?.meta.total ?? 'pending'}`, async () => {
  if (!isEmpty.value) {
    return null
  }
  const current = query.value
  const relaxations = relaxationsOf(current)
  const siblings = current.location_id === undefined ? [] : nearestSiblings(reference.tree.value, current.location_id, 3)
  const counts = await Promise.all([
    ...relaxations.map(relaxation => countOf(relaxation.query)),
    ...siblings.map(hood => countOf(countQuery({ ...current, location_id: hood.id }))),
  ])
  const looser: Suggestion[] = relaxations
    .map((relaxation, index) => ({ label: relaxationLabel(relaxation, current, reference.names.value), count: counts[index] ?? 0, to: { query: toRouteQuery(relaxation.query) } }))
    .filter(item => item.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 2)
  const nearby: Suggestion[] = siblings
    .map((hood, index) => ({ label: hood.name, count: counts[relaxations.length + index] ?? 0, to: { query: toRouteQuery({ ...current, location_id: hood.id, page: undefined }) } }))
    .filter(item => item.count > 0)
  return { looser, nearby }
})

// Map pins: client-side only, so 500 pins never ride in the HTML payload.
const { data: pins } = useFetch<MapResponse>('/api/listings/map', {
  query: computed(() => toFetchQuery(toMapQuery(query.value))),
  server: false,
  lazy: true,
})
/**
 * A chosen neighbourhood centres the map on itself. Otherwise the map centres
 * on the neighbourhoods' centroid — the city node sits east of the catalogue,
 * which would put Bonabéri outside the first view at zoom 12.
 */
const mapCenter = computed<[number, number]>(() => {
  const chosen = query.value.location_id === undefined ? null : findLocation(reference.tree.value, query.value.location_id)?.node ?? null
  if (chosen?.lat && chosen.lng) {
    return [Number(chosen.lng), Number(chosen.lat)]
  }
  const placed = neighbourhoods(reference.tree.value).filter(hood => hood.lat !== null && hood.lng !== null)
  if (placed.length === 0) {
    return [9.7679, 4.0511]
  }
  const mean = (pick: (hood: (typeof placed)[number]) => string | null) => placed.reduce((sum, hood) => sum + Number(pick(hood)), 0) / placed.length
  return [mean(hood => hood.lng), mean(hood => hood.lat)]
})
const mapZoom = computed(() => query.value.location_id === undefined ? 12 : 14)

const view = ref<'list' | 'map'>('list')
const sheet = reactive<{ open: boolean, focus: FilterGroup | null }>({ open: false, focus: null })

async function go(next: SearchQuery): Promise<void> {
  await navigateTo({ query: toRouteQuery({ ...next, page: undefined }) })
}

function openSheet(group: FilterGroup | null): void {
  sheet.focus = group
  sheet.open = true
}

async function apply(next: SearchQuery): Promise<void> {
  sheet.open = false
  await go(next)
}

/** Rent and sale prices differ by two orders of magnitude, and "furnished" is rent-only. */
async function changeType(type: MarketType): Promise<void> {
  const { location_id, property_type_id, min_bedrooms, max_bedrooms, amenity_ids } = query.value
  await go({ type, location_id, property_type_id, min_bedrooms, max_bedrooms, amenity_ids })
}

const location = computed({
  get: () => query.value.location_id ?? '',
  set: (id: string) => {
    void go({ ...query.value, location_id: id === '' ? undefined : id })
  },
})

const currentPage = computed(() => page.value?.meta.current_page ?? 1)
const lastPage = computed(() => page.value?.meta.last_page ?? 1)
const pageLink = (n: number) => ({ query: toRouteQuery({ ...query.value, page: n }) })
const alertTo = computed(() => `/connexion?redirect=${encodeURIComponent(route.fullPath)}`)
</script>

<template>
  <div>
    <TopNav variant="search">
      <LocationField v-model="location" :neighbourhoods="neighbourhoods(reference.tree.value)" />
    </TopNav>

    <FilterBar :query="query" :names="reference.names.value" @open="openSheet" @type="changeType" />

    <main :class="['wrap', 'feed', { 'feed--map': view === 'map' }]">
      <div class="feed__list">
        <FixtureNotice v-if="notCaptured" />
        <template v-else>
          <div class="row-between">
            <h2>{{ heading }}</h2>
            <span class="meta">{{ place }}</span>
          </div>

          <EmptyState
            v-if="isEmpty"
            :type="query.type"
            :description="describeSearch(query, reference.names.value)"
            :relaxations="suggestions?.looser ?? []"
            :neighbours="suggestions?.nearby ?? []"
            :alert-to="alertTo"
          />

          <template v-else>
            <div class="masonry">
              <ListingTile v-for="(listing, index) in page?.data ?? []" :key="listing.id" :listing="listing" :eager="index < 4" />
            </div>
            <nav v-if="lastPage > 1" class="pager" aria-label="Pagination">
              <BaseButton v-if="currentPage > 1" :to="pageLink(currentPage - 1)">Page précédente</BaseButton>
              <span class="meta">Page {{ currentPage }} sur {{ formatAmount(lastPage) }}</span>
              <BaseButton v-if="currentPage < lastPage" :to="pageLink(currentPage + 1)">Page suivante</BaseButton>
            </nav>
          </template>
        </template>
      </div>

      <aside class="mapcol" aria-label="Carte">
        <ClientOnly>
          <MapPanel :pins="pins?.data ?? []" :center="mapCenter" :zoom="mapZoom" @select="id => navigateTo(`/annonce/${id}`)" />
          <template #fallback><div class="mappanel" aria-hidden="true" /></template>
        </ClientOnly>
      </aside>
    </main>

    <div class="fabwrap">
      <BaseButton variant="primary" @click="view = view === 'list' ? 'map' : 'list'">{{ view === 'list' ? 'Carte' : 'Liste' }}</BaseButton>
    </div>

    <FilterSheet
      :open="sheet.open"
      :focus="sheet.focus"
      :query="query"
      :property-types="reference.propertyTypes.value"
      :amenities="reference.amenities.value"
      @close="sheet.open = false"
      @apply="apply"
    />
  </div>
</template>

<style scoped>
.feed{display:grid;grid-template-columns:minmax(0,1fr) 38%;gap:var(--space-5);padding-block:var(--space-4)}
.feed__list{min-width:0}
.feed__list .masonry{margin-top:var(--space-4)}
.mapcol{position:sticky;top:76px;align-self:start;height:calc(100vh - 160px);height:calc(100dvh - 160px)}
.mappanel{height:100%;min-height:320px;border-radius:var(--radius-card);border:1px solid var(--color-hairline);background:#F2EDE5}
.fabwrap{display:none;position:sticky;bottom:var(--space-4);justify-content:center;padding-bottom:env(safe-area-inset-bottom,0px)}
.pager{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-3);padding-block:var(--space-5)}
@media (max-width:1279.98px){
  .feed{grid-template-columns:1fr}
  .mapcol{display:none}
  .fabwrap{display:flex}
  .feed--map .feed__list{display:none}
  .feed--map .mapcol{display:block;position:relative;top:0;height:calc(100vh - 220px);height:calc(100dvh - 220px)}
}
</style>
