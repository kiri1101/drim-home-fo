# Client app Phase B — design spec

**Date:** 2026-10-05
**Repos:** `drim-home` (backend, Stage 1) and `drim-home-fo` (Nuxt client, Stages 2–3)
**Status:** approved in brainstorming; implementation plan to follow
**Follows:** [Phase A](2026-09-20-client-app-mockups-design.md) — six screens approved and merged

## Why this exists

Phase A settled what the product looks like and proved it on six screens in a
published artifact. Nothing of it runs. Phase B builds those screens as a real
Nuxt application on fixture data, so the design is validated in the medium it
ships in and the component layer exists before the remaining 28 screens are
built against it.

Two things surfaced while designing this phase that change its shape. The
listings payload cannot supply the trust score every feed tile displays, and
the local database is empty, so "fixtures captured from the real API" requires
seeded content first. Both make Phase B open in the backend repo.

## Decisions taken in brainstorming

| # | Decision | Reasoning |
|---|---|---|
| 1 | **Fixtures mirror the real API envelope, captured from a running local backend.** | Components then consume the exact `MarketActivityResource` shape. Integration later swaps a data source instead of rewriting components, and shape mismatches surface now rather than at integration. |
| 2 | **Demo content comes from a committed `DemoContentSeeder` in the backend.** | The factories live there, fixtures become reproducible rather than a one-off capture, and every developer gets a working local environment as a side effect. |
| 3 | **Fixtures are served through Nuxt server routes**, not imported into components. | This builds the real SSR data path. At integration each handler body changes from "read a file" to "proxy Laravel" and no component changes. It is also where auth tokens will live later, rather than in the browser. |
| 4 | **The result count is exact** (`48 logements`), accepting a `COUNT(*)` per search. | The count is load-bearing in the design: the feed header states it and the empty state is built entirely from counts. An approximate number that disagrees with the visible results is worse than its cost. |

Carried in from Phase A and unchanged: MapLibre, SSR on public routes,
Tailwind v4 tokens with bespoke components and PrimeVue unstyled only for hard
widgets, Montserrat for UI with Fraunces for display, French default.

## Scope

**In scope:** the backend prerequisites below, captured fixtures, and the three
public pages that carry the six approved screens, running on fixture data with
tests and a production build.

**Out of scope:** authentication and every screen behind it, live API
integration, the admin app, the remaining 28 screens, and the open backend
audit issues `#35`, `#36` and `#37`. Those three sit in this request path and
are real, but mixing cleanup into this work makes the change hard to review.

## Stage 1 — Backend (`drim-home`), one PR

### Reference data that is missing

`LocationSeeder` builds the Cameroon → Douala → neighbourhood tree with
latitude and longitude, and **nothing calls it** — it is absent from
`DatabaseSeeder` and referenced by no test. This is reference data, not demo
content; it belongs in the base seed regardless of Phase B. Two Phase A screens
depend on it: MapLibre needs the coordinates, and the empty state's "nearby
neighbourhood" suggestions need the sibling tree.

`AmenityCategorySeeder` exists but nothing seeds the amenities themselves, so
the listing detail's amenity chips have no source.

### The trust-score gap

A listing embeds `PublicUserResource`, which carries name, agency, bio and
avatar but **no trust score**. Only `PublicAgentResource`, on the dedicated
`/agents/{user}` endpoint, exposes `trust`. Every feed tile in the approved
design shows *Confiance 92*.

Dropping the score from tiles is not an option — verification is the product's
differentiator and the trust colour is reserved to make it mean something.
Fetching it per tile would be an N+1 from the browser. The fix is to eager-load
`user.trustScore` on the listings query and expose a `trust` key on the agent
summary: one join, not one request per tile.

### `DemoContentSeeder`

A dev-only seeder, using the existing factories, producing verified agents with
profiles and trust scores, properties across Douala and Yaoundé, media, and
market activities in **both** rent and sale.

Two properties of this seeder matter more than its existence:

- **Volume is a parameter.** A `--count` option, defaulting to 5,000 listings.
  Query work validated against forty rows is validated against nothing, and the
  option means anyone can re-run at 50,000 and re-check in one command.
- **Distribution is skewed, not uniform.** Five thousand listings spread evenly
  across forty neighbourhoods behaves nothing like five thousand with most of
  them in a handful of popular areas, and reality is the skewed one. Selectivity
  drives PostgreSQL's plan choice, so uniform random data would validate a plan
  the real catalogue never produces.

It must be explicitly dev-only, and it must not write columns an admin can edit
(the rule established by `#105`, where a seeder silently switched off a running
campaign).

### Query pass on the public feed path

Read from `ListingService::search()` and the current indexes. Pagination is
already correct — filters are SQL, `per_page` is capped at 50 (`SearchListingRequest`), and nothing
loads the whole table. These are the defects found:

| # | Finding | Cost at volume |
|---|---|---|
| 1 | The feed eager-loads `property.amenities`, which no tile renders | A pivot join per page for data the design discards |
| 2 | It loads **all** of `property.media` | A twelve-photo listing times fifteen per page is 180 media rows, where the tile needs up to three images and a count |
| 3 | Four separate `whereHas('property', …)` calls for location, type, bedrooms and furnished | Four correlated `EXISTS` subqueries against one table instead of one |
| 4 | The amenity filter nests `whereHas` inside `whereHas` with a count constraint | The most expensive filter, and the first to degrade |
| 5 | `available_from` is an allowed `sort_by` with no index | Sorts the whole filtered set |
| 6 | `media` carries two identical indexes on `(mediable_type, mediable_id)` | Duplicate write cost on every media insert |

Findings 1 and 2 are not database problems. They are contract problems: the
payload was designed before the tile was, so it ships data the tile throws away.
On mobile data in Douala that is bytes, not just milliseconds.

### What scales, and what does not

The fixes above are volume-independent. Eager-loading is bounded by page size
rather than table size, indexed seeks are logarithmic, and one `EXISTS` beats
four at any row count. Three things do not scale flat, and naming them now makes
them decisions rather than surprises:

- **`COUNT(*)` is O(n) over the matched set.** Comfortable into the tens of
  thousands; a real problem in the hundreds of thousands. Exit when needed:
  capped counts (`200+`) or approximate counts.
- **`OFFSET` pagination degrades with depth.** Page one is fast forever; page
  five hundred scans and discards 7,500 rows. An infinite-scroll feed produces
  deep offsets by design. Exit: keyset pagination, which is constant time at any
  depth.
- **The planner changes its mind at thresholds.** An index scan at 5,000 rows
  can become a sequential scan at 50,000 when selectivity estimates shift. The
  cost does not rise gradually; it steps.

That last point is why timing is not the assertion. The PR adds a
**plan-shape test**: it runs `EXPLAIN (ANALYZE, BUFFERS)` against the feed query
and fails if the plan contains a sequential scan over `market_activities` or
`properties`. That assertion holds at any volume and fails loudly the day
someone adds a filter that cannot use an index. The repo already enforces
database invariants this way, in `ForeignKeyIndexTest` and the CONCURRENTLY
sweep.

Both exits stay cheap specifically because the client reaches data through
server routes: changing pagination strategy touches handlers, not screens.

## Stage 2 — Capture fixtures

Run each public endpoint against the seeded local backend and save the
responses verbatim to `drim-home-fo/fixtures/`, through a committed script so
regeneration is one command rather than an afternoon of recall.

Endpoints: `/listings` (several filter combinations, including one that returns
nothing, for the empty state), `/listings/{id}`, `/listings/map`,
`/locations/tree`, `/property-types`, `/amenities`.

Fixtures are committed. They are the Phase B source of truth and must be
diffable, so a payload change shows up in review rather than hiding in a blob.

Diffable has a prerequisite that is easy to miss: **regeneration must be
deterministic.** Factories produce random UUIDs, names and prices, so re-running
the seeder would rewrite every line of every fixture and make the diff useless
at exactly the moment it matters — when a payload shape has changed. The seeder
therefore runs from a fixed random seed, and the capture script writes JSON with
stable key ordering. Re-running both with no code change must produce no diff;
that is itself worth asserting.

## Stage 3 — The Nuxt app (`drim-home-fo`)

### Six screens are three routes

| Approved screen | Route | What it actually is |
|---|---|---|
| Home | `/` | a page |
| Search | `/recherche` | a page |
| Vente | `/recherche?type=sale` | the same page, different market type |
| Filtres | `/recherche` | the same page with the sheet open — UI state |
| Vide | `/recherche` | the same page with zero results — a data state |
| Listing | `/annonce/[id]` | a page |

Building six routes would triple the feed. Filter values live in the URL as
query parameters, which keeps searches shareable, bookmarkable, back-button
correct and server-renderable — and means every filter change is a fresh server
query rather than a stale client-side filter over a prefetched set.

### Token layer

The mockup's `:root` custom properties port into Tailwind v4's `@theme`. Tokens
stay CSS variables rather than becoming Tailwind-only values, for two reasons:
the mockup's component CSS ports across nearly unchanged, and the Phase A
contrast gate keeps working, because it parses `:root` out of a file.

### Components

Taken from the classes the mockup already defines, not invented: `BaseButton`,
`BaseChip`, `SegmentedControl`, `ListingTile`, `PhotoFrame`, `TrustBadge`,
`TrustScore`, `BaseCard`, `TopNav`, `FilterBar`, `FilterSheet`, `EmptyState`,
`MapPanel`. PrimeVue unstyled appears only inside `FilterSheet` and `PhotoDialog`, for
dialog focus handling.

Implementation deviations are recorded in drim-home-fo#9 (PrimeVue 4.5.5 unstyled `Dialog`, also used for the photo viewer; a native select for the neighbourhood field; the +N strip cell; no Surface chip yet).

Price formatting is **one shared function taking market type**. One route means
one tile component means one place where `/mois` can attach to a sale price —
the rule the Phase A copy gate already enforces.

### Server routes

Mirroring the public API one-for-one: `/api/listings`, `/api/listings/[id]`,
`/api/listings/map`, `/api/locations/tree`, `/api/property-types`,
`/api/amenities`. Each reads fixtures in Phase B and proxies Laravel at
integration.

### Map

MapLibre with a vector style, rendered client-side only — WebGL cannot render
during SSR, so the map mounts after hydration behind a placeholder sized to its
final dimensions, so nothing reflows when it appears. Pins come from
`/listings/map`, which is deliberately a separate, lighter endpoint from the
feed query.

**The tile source is an open decision for the plan**, not a detail. MapLibre
renders a style; it does not supply one. The candidates differ on cost and on
who must be reachable for the map to work at all: a hosted vector service with
an API key and a free tier, a no-key public style, or self-hosted tiles. The
launch market is the deciding factor — the map must behave on a slow, expensive
connection, which is the reason MapLibre was chosen over raster tiles in the
first place. Phase B may ship against whichever is fastest to wire, provided the
style URL is configuration rather than a literal.

## Testing and the quality gate

| Layer | What it covers |
|---|---|
| Unit (Vitest) | Price formatting across rent and sale, the tile ladder's photo thresholds, filter-to-query-param mapping |
| Component | `ListingTile`, `FilterSheet`, `EmptyState`, `SegmentedControl` — rendering and state, not snapshots |
| Server routes | Each handler returns the fixture shape and honours its query parameters |
| End-to-end (Playwright) | The three pages render server-side, filters change results, the sheet opens and applies, the empty state offers its alternatives |
| Backend (Pest) | Seeder correctness, the trust key on the listing payload, and the plan-shape assertion |
| Build | `nuxt build` succeeds; no type errors |

The Phase A gates (`verify-contrast`, `verify-copy`, `verify-artifact`) continue
to run against the mockup file. They are not retired when the Nuxt app exists —
the mockup remains the reference the design is checked against, and the token
layer is shared.

## Housekeeping

`drim-home-fo/CLAUDE.md` is stale and contradicts the approved design: it
describes ocean blue and teal, treats logo design as in scope, and names Etsy as
the inspiration. All three were superseded in Phase A. A future session reading
it would build the wrong product. It is rewritten as part of this phase.

## Success criteria

1. The three pages render server-side from fixtures, and the six approved
   screens are all reachable through them.
2. Every screen holds at `<sm`, `sm`, `md`, `lg`, `xl`, `2xl` with French copy —
   the same six breakpoints Phase A was reviewed at.
3. The trust score renders on feed tiles from the listing payload, in one
   request per page.
4. At 5,000 seeded listings with realistic skew, the feed's **page** query
   contains no sequential scan over `market_activities` or `properties`. Its
   `COUNT(*)` may sequentially scan when the filter is not selective enough for
   an index to pay.

   *Amended 2026-10-06, by the user's decision.* As first written, the criterion
   forbade any sequential scan, which is unsound for `COUNT(*)`: when a filter
   matches a large share of the table, a sequential scan is the correct plan and
   forcing an index would cost more. The evidence is `EXPLAIN (ANALYZE, BUFFERS)`
   on the real feed across four filter shapes (default, hot location, sale with a
   price sort, `available_from` sort), recorded in the Stage 1 PR. One shape — a
   hot-location `COUNT(*)` matching 30% of rows — seq-scans correctly while
   falling outside "most rows", which is why the exception is worded by
   selectivity rather than by proportion.
5. Tests pass and `nuxt build` succeeds.
6. You approve the look on the running application.

## Open questions deferred to integration

- Where the API base URL and credentials live once server routes proxy Laravel,
  and how CORS interacts with server-side fetching (the client stops being the
  origin of API calls, which may simplify `config/cors.php`).
- Whether the map endpoint's payload needs clustering before the catalogue
  reaches a size where pin counts hurt the browser.
