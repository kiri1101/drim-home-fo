<script setup lang="ts">
import type { ListingPage, MarketType } from "#shared/types/api";
import type { SearchQuery } from "#shared/utils/search-query";
import {
  bestRelaxations,
  type FilterGroup,
  type Suggestion,
} from "~/utils/search-ui";

/**
 * Four of the six approved screens are this one page: renting, buying, the
 * filter sheet (UI state) and the empty state (a data state). The URL is the
 * whole search, so it is shareable, back-button correct and rendered on the
 * server, and every change is a fresh query rather than a stale client filter.
 */
const route = useRoute();
const query = computed(() => parseSearchQuery(route.query));
/** On the server, this forwards the visitor's cookie and identity into our own /api calls (#28 item 7). */
const requestFetch = useRequestFetch();

const reference = await useReferenceData();

/** One answer to one search: the listings, and the alternatives when there are none. */
interface SearchResult {
  /** The query this answer is for — not necessarily the one in the URL right now. */
  query: SearchQuery;
  page: ListingPage;
  alternatives: { looser: Suggestion[]; nearby: Suggestion[] } | null;
}

/**
 * An alternative is offered only with the count it gives, so one that cannot
 * be counted is dropped (0) rather than guessed.
 */
async function countOf(search: SearchQuery): Promise<number> {
  try {
    return (
      await requestFetch<ListingPage>("/api/listings", {
        query: toFetchQuery(search),
      })
    ).meta.total;
  } catch {
    return 0;
  }
}

/** The empty state's alternatives, each paired with the count it would give. */
async function alternativesTo(
  asked: SearchQuery,
): Promise<{ looser: Suggestion[]; nearby: Suggestion[] }> {
  const siblings =
    asked.location_id === undefined
      ? []
      : nearestSiblings(reference.tree.value, asked.location_id, 3);
  const [looser, nearby] = await Promise.all([
    Promise.all(
      relaxationsOf(asked).map(
        async (relaxation): Promise<Suggestion> => ({
          label: relaxationLabel(relaxation, asked, reference.names.value),
          count: await countOf(relaxation.query),
          to: { query: toRouteQuery(looserSearch(relaxation, asked)) },
        }),
      ),
    ),
    Promise.all(
      siblings.map(
        async (hood): Promise<Suggestion> => ({
          label: hood.name,
          count: await countOf(countQuery({ ...asked, location_id: hood.id })),
          to: {
            query: toRouteQuery({
              ...asked,
              location_id: hood.id,
              page: undefined,
            }),
          },
        }),
      ),
    ),
  ]);
  return {
    looser: bestRelaxations(looser),
    nearby: nearby.filter(item => item.count > 0),
  };
}

/**
 * The key is the search itself, so the answer is cached per search. While a new
 * search loads, Nuxt keeps showing the previous answer; everything that
 * describes results therefore reads `result.query`, not the URL's query.
 */
const {
  data: result,
  error,
  status,
  refresh,
} = await useAsyncData<SearchResult>(
  () => `search:${toApiQuery({ ...query.value, per_page: FEED_PER_PAGE })}`,
  async () => {
    const asked = query.value;
    const page = await requestFetch<ListingPage>("/api/listings", {
      query: toFetchQuery({ ...asked, per_page: FEED_PER_PAGE }),
    });
    return {
      query: asked,
      page,
      alternatives: page.meta.total === 0 ? await alternativesTo(asked) : null,
    };
  },
);

const failure = computed(() => upstreamFailure(error.value));

/*
 * Rendered on the server, a failed search answers with its own status so a
 * crawler never indexes an error as a page (#28 item 1): 429 with how long to
 * wait when the visitor is throttled, otherwise 503 with Retry-After: 30.
 */
if (import.meta.server && failure.value !== null) {
  const throttled = failure.value.status === 429;
  setResponseStatus(useRequestEvent()!, throttled ? 429 : 503);
  useResponseHeader("Retry-After").value = String(
    throttled ? (failure.value.retryAfter ?? 60) : 30,
  );
}

/**
 * The last page, when the answer is for a page past it: an old link to page 9
 * of a search that has since shrunk to 6. A blank grid helps nobody (#28 item 3).
 */
function lastPageIfPastTheEnd(answer: SearchResult | null | undefined): number | null {
  if (!answer) {
    return null;
  }
  const { total, last_page } = answer.page.meta;
  return total > 0 && (answer.query.page ?? 1) > last_page ? last_page : null;
}

const redirectTo = lastPageIfPastTheEnd(result.value);
if (redirectTo !== null) {
  await navigateTo(
    { query: toRouteQuery({ ...result.value!.query, page: redirectTo }) },
    { redirectCode: 302, replace: true },
  );
}
watch(result, (answer) => {
  const last = lastPageIfPastTheEnd(answer);
  if (last !== null) {
    void navigateTo({ query: toRouteQuery({ ...answer!.query, page: last }) }, { replace: true });
  }
});

const notCaptured = computed(() => isNotCaptured(error.value));
const isEmpty = computed(() => result.value?.page.meta.total === 0);
const heading = computed(() =>
  result.value === undefined || result.value === null
    ? "Recherche en cours…"
    : resultHeading(result.value.page.meta.total, result.value.query.type),
);
const place = computed(() => {
  const shown = result.value?.query;
  if (shown === undefined) {
    return "";
  }
  return shown.location_id === undefined
    ? "Tout Douala"
    : (reference.names.value.locations.get(shown.location_id) ?? "Douala");
});

useSeoMeta({
  title: () =>
    result.value
      ? `${heading.value} · ${place.value} · DrymHome`
      : "Recherche · DrymHome",
});

/** Nuxt does not scroll for a query-only change, so new results would open mid-page. */
watch(status, (now, before) => {
  if (import.meta.client && before === "pending" && now !== "pending") {
    window.scrollTo({ top: 0 });
  }
});

/**
 * A chosen neighbourhood centres the map on itself. Otherwise the map centres
 * on the neighbourhoods' centroid — the city node sits east of the catalogue,
 * which would put Bonabéri outside the first view at zoom 12.
 */
const mapCenter = computed<[number, number]>(() => {
  const chosen =
    query.value.location_id === undefined
      ? null
      : (findLocation(reference.tree.value, query.value.location_id)?.node ??
        null);
  if (chosen?.lat && chosen.lng) {
    return [Number(chosen.lng), Number(chosen.lat)];
  }
  const placed = neighbourhoods(reference.tree.value).filter(
    hood => hood.lat !== null && hood.lng !== null,
  );
  if (placed.length === 0) {
    return [9.7679, 4.0511];
  }
  const mean = (pick: (hood: (typeof placed)[number]) => string | null) =>
    placed.reduce((sum, hood) => sum + Number(pick(hood)), 0) / placed.length;
  return [mean(hood => hood.lng), mean(hood => hood.lat)];
});
const mapZoom = computed(() =>
  query.value.location_id === undefined ? 12 : 14,
);

const view = ref<"list" | "map">("list");

/**
 * The map costs a megabyte of script and up to 500 pins, so it is built only
 * once its column is on screen: at xl and wider from the start, below that on
 * the first press of "Carte". Once wanted it stays mounted.
 */
const mapWanted = ref(false);
// Mirrors the CSS breakpoint where the map column appears (max-width:1279.98px hides it).
const wideScreen = import.meta.client
  ? window.matchMedia("(min-width: 1280px)")
  : null;
function wantMapIfWide(): void {
  if (wideScreen?.matches) {
    mapWanted.value = true;
  }
}
wantMapIfWide();
wideScreen?.addEventListener("change", wantMapIfWide);
onBeforeUnmount(() => wideScreen?.removeEventListener("change", wantMapIfWide));

function toggleView(): void {
  view.value = view.value === "list" ? "map" : "list";
  if (view.value === "map") {
    mapWanted.value = true;
  }
}
const sheet = reactive<{ open: boolean; focus: FilterGroup | null }>({
  open: false,
  focus: null,
});

async function go(next: SearchQuery): Promise<void> {
  await navigateTo({ query: toRouteQuery({ ...next, page: undefined }) });
}

function openSheet(group: FilterGroup | null): void {
  sheet.focus = group;
  sheet.open = true;
}

async function apply(next: SearchQuery): Promise<void> {
  sheet.open = false;
  await go(next);
}

/** Rent and sale prices differ by two orders of magnitude, and "furnished" is rent-only. */
async function changeType(type: MarketType): Promise<void> {
  const {
    location_id,
    property_type_id,
    min_bedrooms,
    max_bedrooms,
    amenity_ids,
  } = query.value;
  await go({
    type,
    location_id,
    property_type_id,
    min_bedrooms,
    max_bedrooms,
    amenity_ids,
  });
}

const location = computed({
  get: () => query.value.location_id ?? "",
  set: (id: string) => {
    void go({ ...query.value, location_id: id === "" ? undefined : id });
  },
});

const currentPage = computed(() => result.value?.page.meta.current_page ?? 1);
const lastPage = computed(() => result.value?.page.meta.last_page ?? 1);
const pageLink = (n: number) => ({
  query: toRouteQuery({ ...(result.value?.query ?? query.value), page: n }),
});
const alertTo = computed(
  () => `/connexion?redirect=${encodeURIComponent(route.fullPath)}`,
);
</script>

<template>
  <div>
    <TopNav variant="search">
      <LocationField
        v-model="location"
        :neighbourhoods="neighbourhoods(reference.tree.value)"
      />
    </TopNav>

    <FilterBar
      :query="query"
      :names="reference.names.value"
      @open="openSheet"
      @type="changeType"
    />

    <main :class="['wrap', 'feed', { 'feed--map': view === 'map' }]">
      <div
        class="feed__list"
        :aria-busy="status === 'pending' ? 'true' : 'false'"
      >
        <FixtureNotice v-if="notCaptured" />
        <div v-else-if="error" class="search-failure" role="alert">
          <p v-if="failure?.status === 429">
            Trop de recherches en peu de temps. Réessayez dans {{ failure.retryAfter ?? 60 }}
            {{ (failure.retryAfter ?? 60) === 1 ? "seconde" : "secondes" }}.
          </p>
          <p v-else>Les annonces n’ont pas pu être chargées.</p>
          <BaseButton @click="() => refresh()">Réessayer</BaseButton>
        </div>
        <template v-else>
          <div class="row-between">
            <h2>{{ heading }}</h2>
            <span v-if="place" class="meta">{{ place }}</span>
          </div>

          <template v-if="result">
            <EmptyState
              v-if="isEmpty"
              :type="result.query.type"
              :description="describeSearch(result.query, reference.names.value)"
              :relaxations="result.alternatives?.looser ?? []"
              :neighbours="result.alternatives?.nearby ?? []"
              :alert-to="alertTo"
            />

            <template v-else>
              <div class="masonry">
                <ListingTile
                  v-for="(listing, index) in result.page.data"
                  :key="listing.id"
                  :listing="listing"
                  :eager="index < 4"
                />
              </div>
              <nav v-if="lastPage > 1" class="pager" aria-label="Pagination">
                <BaseButton
                  v-if="currentPage > 1"
                  :to="pageLink(currentPage - 1)"
                  >Page précédente</BaseButton
                >
                <span class="meta"
                  >Page {{ currentPage }} sur {{ formatAmount(lastPage) }}</span
                >
                <BaseButton
                  v-if="currentPage < lastPage"
                  :to="pageLink(currentPage + 1)"
                  >Page suivante</BaseButton
                >
              </nav>
            </template>
          </template>
        </template>
      </div>

      <aside class="mapcol" aria-label="Carte">
        <ClientOnly>
          <LazySearchMap
            v-if="mapWanted"
            :query="query"
            :center="mapCenter"
            :zoom="mapZoom"
            @select="id => navigateTo(`/annonce/${id}`)"
          />
          <div v-else class="mappanel" aria-hidden="true" />
          <template #fallback
            ><div class="mappanel" aria-hidden="true"
          /></template>
        </ClientOnly>
      </aside>
    </main>

    <div class="fabwrap">
      <BaseButton variant="primary" @click="toggleView">{{
        view === "list" ? "Carte" : "Liste"
      }}</BaseButton>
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
.feed {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 38%;
  gap: var(--space-5);
  padding-block: var(--space-4);
}
.feed__list {
  min-width: 0;
}
.feed__list[aria-busy="true"] {
  opacity: 0.6;
}
.search-failure {
  display: grid;
  gap: var(--space-3);
  justify-items: start;
  padding-block: var(--space-5);
}
.feed__list .masonry {
  margin-top: var(--space-4);
}
.mapcol {
  position: sticky;
  top: 76px;
  align-self: start;
  height: calc(100vh - 160px);
  height: calc(100dvh - 160px);
}
.mappanel {
  height: 100%;
  min-height: 320px;
  border-radius: var(--radius-card);
  border: 1px solid var(--color-hairline);
  background: #f2ede5;
}
.fabwrap {
  display: none;
  position: sticky;
  bottom: var(--space-4);
  justify-content: center;
  padding-bottom: env(safe-area-inset-bottom, 0px);
}
.pager {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding-block: var(--space-5);
}
@media (max-width: 1279.98px) {
  .feed {
    grid-template-columns: 1fr;
  }
  .mapcol {
    display: none;
  }
  .fabwrap {
    display: flex;
  }
  .feed--map .masonry,
  .feed--map .pager {
    display: none;
  }
  .feed--map .mapcol {
    display: block;
    position: relative;
    top: 0;
    height: calc(100vh - 300px);
    height: calc(100dvh - 300px);
  }
}
</style>
