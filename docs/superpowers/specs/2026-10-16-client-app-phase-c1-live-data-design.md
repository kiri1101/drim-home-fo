# Phase C1: the client on live data

**Date:** 2026-10-16
**Status:** design approved section by section; this written spec awaits review.
**Repositories:** `drim-home` (backend) and `drim-home-fo` (client). Two PRs, backend first.
**Closes when merged:** drim-home-fo#28.

## Why

Phase B shipped the six approved screens on captured API responses ("fixtures"). That made the look reviewable without a running backend. It also left two demo limits:
- only some filter combinations work;
- most map pins open a listing that was never captured.

Phase C connects the client to the real Laravel API. C1 is its first part: the three public pages run on live data. It also lays the foundation the later parts build on: how the Nuxt server talks to Laravel, how Laravel recognises the visitor behind it, how errors travel, and what CI tests against.

## The phase this belongs to

**The end state for Phase C** (decided 2026-10-16): everything wired to the live API and tested locally. Deployment to the VPS is its own later phase.

Phase C is split into parts. Each gets its own spec, plan and PR, in this order:

| Part | What it covers |
|---|---|
| **C1, live data** (this spec) | Public pages on the live API through the Nuxt server; visitor identity and rate limits; errors; real demo photos; the fixtures retired; CI on a real Laravel |
| **C2, accounts** | Email-and-password sign-in and sign-up, plus agent sign-up. The token is kept in the Nuxt server's encrypted session cookie, never in browser JavaScript. Also: the seven account screens, French paths for email links, the top bar's signed-in state, returning to the page you came from, and the CSRF defences (below) |
| **C3, social sign-in** | Google, Facebook and Apple through the Nuxt server. The provider apps come from the user. Apple needs an HTTPS tunnel domain locally. CI uses a stand-in provider |
| **C4, saved listings** | The tile heart works, plus a "Mes favoris" page |
| **C5, visit requests** | Submitting the identity check and seeing its status, the request form, the renter's visits list, and clear messages when a gate blocks (signed in, email confirmed, identity verified) |

Each part reuses C1's data path; C2 adds the token in one place.

## Scope

**In scope:**
- the backend changes C1 needs: proxy trust, device-aware rate limits, the demo photo pool;
- the client's six server routes moved from fixtures to Laravel;
- error mapping and the HTTP statuses of pages;
- every item of drim-home-fo#28;
- the fixtures retired;
- the tests' data source;
- the client CI running against a seeded Laravel;
- the local setup.

**Out of scope:**
- every C2–C5 feature;
- deployment;
- the admin app;
- an error-tracking service;
- the browser support floor (drim-home-fo#49);
- the map tile source (drim-home-fo#3).

## 1. The data path

### On the Nuxt server

**`server/utils/laravel.ts`** exports `laravel(event, path, query?)`. It is the only way the Nuxt server reaches Laravel.
- **Same paths, same responses.** Each server route keeps its path and response. It replaces `readFixture(key)` with a call to Laravel, passing the canonical query it already builds (`toApiQuery`). The fixtures *were* Laravel responses, so the shared types and the pages stay as they are. This is what the Phase B spec promised: "at integration only route bodies change".
- **The base URL** comes from server-only runtime config: `NUXT_API_BASE`. That is `http://drim-home.test` locally and `http://127.0.0.1:8000` in CI. It never reaches the browser.
- **Timeout:** calls time out after **8 seconds**.
- **Forwarded headers.** Every call forwards the visitor, not the Nuxt server:
  - `X-Forwarded-For` (the visitor's IP);
  - `X-Device-Id` (below);
  - `User-Agent`;
  - `Accept-Language`.

**The visitor context.** A server middleware, `server/middleware/visitor.ts`, works out the visitor once per incoming request and stores it on `event.context.visitor`: IP, device ID, `User-Agent` and `Accept-Language`.
- **The IP** is read from the connection. An incoming `X-Forwarded-For` is trusted only when `NUXT_TRUST_PROXY` is set, which production needs behind nginx. Otherwise anyone could forge their IP through us.
- **The device ID** comes from the `__Host-drym_did` cookie. When it is missing, the middleware creates a random 128-bit value (a UUID v4) and sets the cookie on the response. So even a visitor's first request carries one.
  - Attributes: `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, `Max-Age=31536000` (one year), no `Domain`.
  - **Why the `__Host-` prefix:** it forces `Secure`, `Path=/` and no `Domain`, so a sibling subdomain cannot plant or overwrite the cookie.
  - **Why the cookie carries no CSRF risk:** it grants nothing, and every C1 route only reads public data. A forged cross-site request could at most spend that visitor's own rate-limit budget.
- **Server-rendered pages.** They call our own `/api/*` routes through **`useRequestFetch()`**, so cookies and the visitor context reach the internal call (drim-home-fo#28, item 7). A bare `$fetch` would make the internal call look like it came from the Nuxt server itself.
  - **The plan's first task verifies** that the context survives the internal call. If it does not, the identity travels in headers instead, which the middleware accepts only from the Nuxt server itself.

**Caching.**
- The location tree, property types and amenities change rarely and every page needs them. They are cached in the Nuxt server for **10 minutes**, stale-while-revalidate (`defineCachedEventHandler`).
- Listings, single listings and map pins are never cached.

**Images.**
- Images load straight from Laravel's public storage, not through the Nuxt server.
- The CSP's `img-src` gains that origin from build-time config, **`NUXT_MEDIA_ORIGIN`**. It works the way the map origin already does, with the same build-time caveat (drim-home-fo#33).

### On the backend

**Proxy trust.**
- Laravel trusts `X-Forwarded-For` only from the addresses listed in **`TRUSTED_PROXIES`**: `127.0.0.1` locally and in CI, set per environment in production.
- **Never `*`.** The backend stays publicly reachable for payment webhooks, social callbacks and the admin app. Trusting every caller would let anyone fake their IP, which would bypass rate limits and the guest country fence.

**Rate limits by device, with a per-IP ceiling.**
- **The problem with per-IP limits.** A whole LAN shares one public IP. On mobile data, carrier-grade NAT can put thousands of phones behind one address. Limiting guests by IP alone means one busy device, or one scraper on the same carrier, blocks everyone behind it.
- **The `api` limiter** becomes several limits, checked together:
  - **Signed-in users** are keyed by user ID, as today.
  - **Guests** are keyed by the `X-Device-Id` header, at **60 a minute**. Laravel accepts that header only from trusted proxies, and only when it is a well-formed UUID. Without a valid one, the guest is keyed by IP at the same rate.
  - **Every request**, signed in or not, also counts against a per-IP ceiling of **1,000 a minute**.
- **Why the ceiling must exist:** a client that drops cookies, which scrapers typically do, gets a new device ID on every request and would never hit the device limit. The ceiling stops it.
- **Configuration.** All values come from config:

  | Variable | Default |
  |---|---|
  | `API_RATE_LIMIT_PER_MINUTE` | 60 |
  | `API_RATE_LIMIT_PER_IP_PER_MINUTE` | 1,000 |
  | `SENSITIVE_RATE_LIMIT_PER_MINUTE` | 5 (the existing `sensitive` limiter) |

  - **CI raises them.** Every browser test comes from one machine and would otherwise share one budget.
  - **The ceiling is a starting value.** How many people really share one IP on MTN or Orange data in Douala is unknown. Tune it from real traffic after launch.

**Backend tests.** Each is proven by breaking the code it protects:
- a spoofed `X-Forwarded-For` from an untrusted address is ignored; from a trusted one it is honoured;
- `X-Device-Id` from an untrusted address is ignored;
- two device IDs behind one IP get separate budgets;
- the per-IP ceiling still applies across devices;
- a signed-in user is limited per user.

## 2. Errors, statuses and drim-home-fo#28

**One error shape.**
- When Laravel answers 4xx, `laravel()` rethrows with the same status and carries Laravel's own error body in `data`: `message`, and `code`, `errors` (per field) and `meta` when Laravel sends them.
- C1 reads only the status. C2's forms and C5's gates will read the rest unchanged.

**Upstream failures** map to gateway statuses:

| What happened | Status the Nuxt server answers |
|---|---|
| Laravel answered 5xx | 502 |
| Laravel could not be reached | 503 |
| The 8-second timeout | 504 |
| Laravel answered 429 | 429, with Laravel's `Retry-After` |

**The pages.**
- **Listing not found** gives the French 404, as today.
- **Search page when its listing request fails.** The page shows "Les annonces n’ont pas pu être chargées" as today. When rendered on the server, the response itself now carries the status, so crawlers never index an error as a page (#28 item 1):
  - 503 with `Retry-After: 30` for upstream failures;
  - 429 with Laravel's `Retry-After` for rate limits, and the page tells the visitor when to retry.
- **Out-of-range page** (`?page=999`) gives a 302 redirect to the last existing page (#28 item 3). Old links break as listings are removed, and a blank grid helps nobody.

**Logging.**
- Every upstream failure is logged by the Nuxt server as one line: method, path (without the query), status and duration.
- No cookies, tokens or headers are logged.
- This is the interim error tracking #28 item 5 asks for, until a tracker exists.

**Search-page fixes.**
- **Bounded fan-out (#28 item 2).** The empty state relaxes all amenities as one suggestion instead of one per amenity. That caps it at 3 relaxations plus 3 neighbourhoods, so at most 6 count requests, whatever the URL holds.
- **Sort kept (#28 item 4).** Relaxation links keep the user's sort, as the neighbour links already do.

**The rest of #28.**
- #28 item 6, the fixture-mode noise, disappears with the fixtures.
- #28 item 8, image origins in the CSP, is in Section 1.

## 3. Demo photos

The demo catalogue gets **real stock photos**, decided 2026-10-16.

**Source and licence.**
- The source is **Pexels**: free for commercial use, no attribution required. Its rules forbid only reselling the photos unaltered or implying the photographer endorses us.
- **Why not Unsplash:** its licence forbids building a "similar or competing service", which is murkier for a property site.
- **Credits:** `database/seeders/demo-photos/CREDITS.md` records each photo's source URL, photographer and licence. A test fails if any photo in the folder has no credit.

**The set.** About 80 photos, chosen to fit Douala and the seven property types:
- interiors shared by the residential types: living rooms, bedrooms, kitchens, bathrooms;
- exteriors per type: apartment blocks, houses and villas, small buildings for studios and rooms, plots of land, commercial and industrial premises.

**Curation.**
- It goes through the Pexels API, using a free API key the user provides.
- **Before anything is committed**, the user approves a contact sheet of the candidates. How the photos look is the user's call.

**Agent avatars stay as initials.** The demo seed creates no avatar photos.
- **Why not stock portraits:** a stranger's face on a fictional agent would present a real person as working on DrymHome. That is misleading, and possibly a problem under the licence.
- **Why remove the existing avatar rows:** they have no files, so once the fixtures are gone they would show as broken images.

**Storage.**
- **The originals** are resized to at most 1,600 px wide, compressed to about 150 KB, and committed under `database/seeders/demo-photos/`: about 12 MB in total.
  - **Why not Git LFS:** CI checkouts would exceed GitHub's free monthly LFS bandwidth within weeks.
- **The variants** (400, 800 and 1,600 px, each in WebP and JPEG) are built from the originals by the existing media pipeline, so they match production exactly.
  - They are never committed.
  - A new command, `demo:photos`, builds them, and `demo:seed` runs it.
  - `demo:photos` skips any variant that already exists, so a restored cache costs nothing.
  - CI caches them, keyed on a hash of the originals.

**How about 37,500 media rows share 80 photos.**
- **Why a pool at all:** each variant's URL comes from its media row's UUID. Real files for every row would mean roughly 225,000 files and several GB.
- **The mechanism:**
  - The `media` table gains a nullable **`pool_key`** column, with no index because nothing queries it.
  - When `pool_key` is set, `variantPath()` resolves to `demo/{pool_key}/{width}.{format}` instead of `m/{uuid}/…`.
  - Pooled rows carry the photo's real width and height, so `availableWidths()` and `variantUrls()` work unchanged.
- **Who sets it:** only `demo:seed`. It picks a photo deterministically from the property type, the photo's position and the listing. The 5,000-listing set therefore comes out identical on every run, and every count stays the same.
- **Safeguards** (shared files must never be deleted through one row):
  - Concealing or deleting a pooled media row changes the row but never touches the pool's files. A test proves it.
  - `VerifyProductionSafety` fails if any media row has a `pool_key`, so demo data cannot reach a real database unnoticed.
- **The trade-off:** it is a production schema column that exists for demo data. It is nullable, documented, has no index, and is guarded both ways. The alternatives are worse:
  - a web-server rewrite that serves pool files for missing paths;
  - hundreds of thousands of copies.

**Demo videos.** They keep having no files. The client's tiles and photo viewer show images only, so nothing renders them today. If a page ever does, the demo seed has to stop creating them first.

**Where the images are served from.** Laravel's public disk, after `storage:link`: `http://drim-home.test/storage/…` locally and `http://127.0.0.1:8000/storage/…` in CI. That address is `NUXT_MEDIA_ORIGIN`.

## 4. Retiring the fixtures

**Deleted:**
- the 293 files in `fixtures/`;
- `server/utils/fixtures.ts` and `server/utils/fixture-path.ts`, with their tests;
- the `server/routes/fixture-media/…` placeholder route;
- `scripts/capture-fixtures.mjs`, the `fixtures:capture` and `fixtures:check` scripts, and their tests;
- the `.gitattributes` line and the `nitro.serverAssets` entry that existed only for the fixtures;
- `FixtureNotice.vue` and `app/utils/not-captured.ts` (`isNotCaptured()`), with their tests;
- the error page's "outside the demo" branch;
- the README's "What the demo contains" section;
- the two fixture traps in `CLAUDE.md`: `eol=lf` and the capture script's import constraint.

**For users, both demo limits disappear:** every filter combination returns real results, and every map pin opens its listing.

**What stays:** `shared/utils/search-query.ts` remains the single search model (page URL, server-route query, Laravel query). Only `fixtureKeys` goes.

## 5. Tests and CI

### Where the tests get their data

**The snapshot.** A Playwright global setup, `test/browser/global-setup.ts`, queries Laravel once before the suite and writes a git-ignored snapshot, `test/browser/.api-snapshot.json`. It holds:
- the reference data;
- the first page of each market;
- one listing per case the tests need;
- the totals they assert.

`support.ts` reads the snapshot, so its helpers keep their names and every spec keeps working. The uncaptured-pin helpers go, because that case no longer exists.

**Counts come from the snapshot, not from literals.**
- About 20 assertions hard-code numbers such as "4 285 logements". They are rewritten to compare against the snapshot's totals.
- The numbers are formatted by a small grouping function inside the tests, never the app's own formatter, so a test cannot pass by reusing the code it checks.
- **The tests still prove the page shows exactly what the API says**, digit grouping included. A change to the demo seed no longer breaks tests that are not wrong.

**The other suites.**
- **`test:api`** runs the server routes against the live Laravel: `drim-home.test` locally, the seeded one in CI.
- **The component tests** mock their data and are unaffected.

### CI on a real Laravel

The client workflow `.github/workflows/app.yml`.

**Access to the backend.** It checks out `kiri1101/drim-home` with a **read-only deploy key**, stored as the secret `BACKEND_DEPLOY_KEY`.
- **Why a deploy key:** it is scoped to that one repository, carries no user account, and does not expire. A fine-grained personal token would act as the user and expire within a year.

**Branch matching.** If the backend has a branch with the same name as the client branch under test, CI checks that out. Otherwise it uses `main`. Paired work is therefore tested together before either side merges.

**Bringing the backend up:**
- Postgres 16 as a service, with PHP 8.4 and the extensions the backend's own CI uses. Composer dependencies are cached.
- `.env` from `.env.example`, with CI overrides:
  - `TRUSTED_PROXIES=127.0.0.1`;
  - raised rate limits;
  - `MAIL_MAILER=log`;
  - a generated app key.
- `migrate:fresh --seed`, `demo:seed` and `storage:link`. The photo variants come from the cache.
- `php artisan serve` on `127.0.0.1:8000`. The job waits on Laravel's `/up` health route before going further.

**Then the client's steps as today,** built with `NUXT_API_BASE` and `NUXT_MEDIA_ORIGIN` pointing at that server: typecheck, unit, component, `test:api`, build, and the browser suite.

**Run time.** It is unmeasured until the plan's first CI task. If `demo:seed` dominates the run, the fallback is caching a database dump keyed on the backend commit and restoring it in seconds.

**Unchanged:** the backend's own CI and the mockup gates.

### Local setup

The README's "Running the app" covers:
- Laragon serving `drim-home.test`, with `storage:link`;
- the client's `.env` (`NUXT_API_BASE`, `NUXT_MEDIA_ORIGIN`);
- raising the backend's rate limits for development;
- running `demo:seed`, which builds the photos.

## 6. Order of work

**1. Backend PR (`drim-home`).**
- Proxy trust.
- The device-aware rate limits and their config.
- `pool_key`, its migration, its guards and the `VerifyProductionSafety` check.
- The demo photo set, `CREDITS.md` and `demo:photos`.
- The demo seed creates no avatars.
- devLog and prodLog entries. prodLog lists `TRUSTED_PROXIES` and the three rate-limit variables as deploy steps.

Email links stay as they are; C2 changes them.

**2. Client PR (`drim-home-fo`), on a branch with the same name.**
- `laravel()` and the visitor middleware.
- The six routes switched, with caching.
- The CSP image origin.
- Error mapping and page statuses.
- The #28 fixes.
- The fixtures retired.
- The test snapshot.
- The CI workflow and the README.

It merges after the backend PR, and its PR body closes drim-home-fo#28.

**What the user provides:**
- the deploy key (added to the backend as a deploy key, and to the client as the secret);
- a free Pexels API key;
- approval of the photo contact sheet before it is committed.

## Success criteria

1. Home, rent search, sale search, the empty state, the filter sheet and the listing page render from the live Laravel, locally and in CI, with no fixture files in the client repo.
2. Laravel sees the visitor, not the Nuxt server. The backend tests prove all of the following:
   - per-device budgets behind one IP;
   - the per-IP ceiling;
   - per-user limits;
   - spoofed headers ignored from untrusted addresses.
3. Real photos load on every screen the gates cover, at all six widths, with no CSP violation.
4. Error behaviour matches Section 2: 404, 503 and 429 with `Retry-After`, the out-of-range redirect, and upstream failures logged.
5. drim-home-fo#28 is closed by the client PR.
6. The client's whole suite passes in CI against a freshly seeded Laravel, and the backend suite passes in its own CI.
7. `VerifyProductionSafety` fails on any media row with a `pool_key`.

## Open questions the plan settles first

**The guest country fence.** Locally and in CI, Laravel sees `127.0.0.1`, so a guest gets no inferred country. This should give the same unfenced catalogue the fixtures were captured from. The plan checks it before relying on it.

**The visitor context and `useRequestFetch()`.** The plan proves the context survives the internal call (Section 1), or switches to the header fallback.

**How long `demo:seed` takes on a CI runner.** The plan measures it, and uses the database-dump cache if seeding dominates.

## Decisions recorded

| Decision | Reason |
|---|---|
| The Nuxt server is the only way to Laravel (a typed proxy, not a blanket route rule, not browser calls) | Keeps the backend's paths and shapes private, keeps query canonicalisation and per-route caching, and gives C2 one place to add the token |
| Tests run against a real Laravel in CI | The user's choice: realism over speed. Fixtures retire completely. |
| Guests are rate-limited per device, with a per-IP ceiling | Shared IPs, from LANs and carrier-grade NAT, must not block innocent visitors. The ceiling still stops clients that drop cookies |
| The device cookie is `__Host-drym_did`, `SameSite=Lax` | It grants nothing in C1, so it carries no CSRF risk. The prefix blocks cookie tossing from subdomains |
| CSRF defences land in C2, with the first state-changing request | They are: `SameSite=Lax` on the session cookie, no state change on `GET`, an `Origin` / `Sec-Fetch-Site` check on every state-changing request, JSON-only bodies for actions, the `__Host-` prefix, and the enforced CSP. CSRF tokens are left out: they add a dependency and little protection on top of the others |
| Real stock photos from Pexels, shared through a pool with `pool_key` | Convincing demos without hundreds of thousands of files, guarded so demo data cannot reach production |
| No stock portraits as agent avatars | A real person's face must not represent a fictional agent |
| A read-only deploy key for the backend checkout | Scoped to one repository, no user account, no expiry |
