# Phase C1: the client on live data

**Date:** 2026-10-16
**Status:** approved 2026-10-16. Amended the same day, at the user's request during planning, with the public throttle, the Redis catalogue cache and its performance tests (Section 2).
**Repositories:** `drim-home` (backend) and `drim-home-fo` (client). Three PRs: two backend, then the client.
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
- the backend changes C1 needs: proxy trust, device-aware rate limits (the public routes included), Redis, the catalogue cache and its performance tests, the demo photo pool;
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
  - **Verified while planning: the context does not survive the internal call.** Nitro hands an in-process call only `_platform` and `waitUntil`, and the call has no socket, so no IP.
  - The identity therefore travels in headers. The outer request writes the visitor into its own headers, which `useRequestFetch()` forwards, with a random key generated per process. The inner request believes them only with that key, and copies a visitor sends are stripped first.

**Caching.**
- The location tree, property types and amenities change rarely and every page needs them. They are cached in the Nuxt server for **10 minutes**, stale-while-revalidate (`defineCachedEventHandler`).
- Listings, single listings and map pins are not cached in the Nuxt server. Laravel caches them (Section 2), where writes can empty the cache.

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
- **A new `public` limiter covers the public read routes,** which have no throttle today (found during planning): reference data, plans, listings, the map, agent profiles, reviews and trust scores.
  - It uses the same keys, at **120 a minute** per device or user, under the same per-IP ceiling.
  - **Why higher than `api`:** one search page fans out into its feed, its map and up to 6 counts. A visitor browsing quickly needs more than the signed-in baseline.
  - Each limiter counts its own ceiling: Laravel prefixes every limit's key with its limiter's name.
- **Why the ceiling must exist:** a client that drops cookies, which scrapers typically do, gets a new device ID on every request and would never hit the device limit. The ceiling stops it.
- **Configuration.** All values come from config:

  | Variable | Default |
  |---|---|
  | `API_RATE_LIMIT_PER_MINUTE` | 60 |
  | `PUBLIC_RATE_LIMIT_PER_MINUTE` | 120 |
  | `API_RATE_LIMIT_PER_IP_PER_MINUTE` | 1,000 |
  | `SENSITIVE_RATE_LIMIT_PER_MINUTE` | 5 (the existing `sensitive` limiter) |

  - **CI raises them.** Every browser test comes from one machine and would otherwise share one budget.
  - **The ceiling is a starting value.** How many people really share one IP on MTN or Orange data in Douala is unknown. Tune it from real traffic after launch.

**Backend tests.** Each is proven by breaking the code it protects:
- a spoofed `X-Forwarded-For` from an untrusted address is ignored; from a trusted one it is honoured;
- `X-Device-Id` from an untrusted address is ignored;
- two device IDs behind one IP get separate budgets;
- the per-IP ceiling still applies across devices;
- a signed-in user is limited per user;
- every public read route is throttled by the `public` limiter, at its own rate.

## 2. Caching

Added 2026-10-16 at the user's request, during planning. The catalogue will be large, so caching lands now rather than after launch.

### Redis

**Redis becomes the cache store, and with it the rate limiter's store.**
- **Locally:** Redis 8.10, the official build from packages.redis.io, running in WSL2 (Ubuntu) on `127.0.0.1:6379`. WSL forwards localhost, so PHP reaches it at that address.
  - This was amended during execution, at the user's request. It replaced Laragon's Redis 5.0.14, an unmaintained Windows port; Redis publishes no current Windows builds.
  - Laragon's own Redis is switched off, and a hidden logon task ("WSL Redis keep-alive") keeps the distro running.
  - PHP lacks the phpredis extension today. The fix is the official Windows build, `php_redis-6.3.0-8.4-ts-vs17-x64` from downloads.php.net, enabled in Laragon's `php.ini`.
- **In CI:** a `redis:8` service, and `redis` in setup-php's extension list, in both the backend's CI and the client's.
- **In production:** `php8.4-redis` and Redis 8, set up in the deployment phase. The whole stack is aligned on Redis 8.
- **Why phpredis rather than predis:**
  - it is a C extension;
  - it adds no Composer dependency;
  - it is already Laravel's configured client (`REDIS_CLIENT=phpredis`).

  predis is the fallback only if the extension cannot be installed, and would need dependency approval.
- **Why not stay on the database store:** every cache read would be a Postgres query, which is the load the cache exists to remove. And every rate-limited request would write a row.
- `.env.example` switches to `CACHE_STORE=redis`. Sessions and queues stay on the database: they are outside C1.
- **Tests use their own Redis databases** (`REDIS_DB=14`, `REDIS_CACHE_DB=15` in `phpunit.xml`), so flushing the cache in a test never wipes a developer's cache.

### What is cached

The public catalogue is cached in Laravel, for every caller: the Nuxt server, the admin app and any future client share one cache.

| Payload | Keyed by | Kept for | Emptied by |
|---|---|---|---|
| Listing feed (`GET /listings`) | the canonical filters, the page, the fenced country | 60 s | the listings version |
| Map pins (`GET /listings/map`) | the canonical filters, the fenced country | 60 s | the listings version |
| One listing (`GET /listings/{id}`) | the listing | 60 s | the listings version |
| Location tree, with its counts | nothing | 60 s | the listings version |
| Property types, amenities | nothing | 1 hour | the reference version |

- **The two lifetimes are config:** `CATALOGUE_CACHE_TTL` (60) and `CATALOGUE_REFERENCE_CACHE_TTL` (3,600). Zero turns caching off, which helps when debugging.
- **The canonical key** is built from the validated filters, sorted by name, with amenity IDs sorted too. So `?a=1&b=2` and `?b=2&a=1` share one entry.
- **Only the first 5 pages of a feed are cached.** Deeper pages are rare, and leaving them out bounds how many entries one search can create.

### How entries are emptied

**Version keys, not deletion.**
- Each family has a version number in the cache: `catalogue:listings:version` and `catalogue:reference:version`.
- Every entry's key contains its family's current version.
- Emptying a family is one increment. The old entries become unreachable and expire on their own.
- **Why not delete entries:** a write would have to know every key it affects, such as every filter combination a listing appears in. That is unknowable.

**What bumps the listings version:**
- model events (`saved` and `deleted`) on listings, properties, media and locations. `saved` also covers a soft-delete `restore()`;
- explicit bumps where no model event fires:
  - the bulk archive in `UserModerationService` (a suspended agent's listings);
  - the raw `UPDATE` in `ListingTakedownService` (listings returned to draft).
- The amenity `sync()` in `PropertyService` needs no bump of its own (found during planning). `update()` always saves the property, and Eloquent fires `saved` even for a model with nothing dirty.

**What bumps the reference version:** model events on property types, amenities and amenity categories.

**Bumps wait for the transaction to commit** (`DB::afterCommit`). Otherwise a request arriving between the bump and the commit would rebuild the entry from the old data, and keep it for 60 seconds.

**What is never bumped for:** the agent's name, avatar and trust score inside listing payloads. They follow the 60-second lifetime only.
- **Why:** users and profiles are saved for reasons unrelated to the catalogue, such as sign-ins and settings. Bumping on them would empty the cache constantly.
- **Nothing safety-critical depends on them.** Suspending an agent archives their listings through the bulk path, which bumps.

### Invariants

- **Entries are plain arrays.**
  - The cached value is the JSON-ready array (`->response()->getData(true)`), never a model or a resource.
  - With `serializable_classes=false`, an object would come back as an incomplete class.
  - The tests run on the real Redis store, because the array store keeps objects in memory and hides the fault. This is an existing project invariant.
- **Payloads carry no viewer state.**
  - No resource in a listing payload reads the signed-in user today. That is what makes one entry safe to share between callers, and a test enforces it.
  - So C4's saved-listing hearts come from a separate request, never from a field inside the listing payload.
- **The fenced country is part of the key.** A visitor fenced to one country never receives another country's cached results.
- **Freshness checks still run on a hit:**
  - Validation still runs, including its indexed existence checks on location, type and amenity IDs.
  - The single listing's route binding still loads the listing. So a listing that stops being active answers 404 at once, even while its payload is cached.

### Performance tests

They count database queries rather than measure time. A query count is the same on any machine; timings on a CI runner are noise.
- A repeated feed, map, tree or reference request queries no listing, property or media table.
- A repeated single listing runs only its route-binding query.
- A cached entry survives the Redis round trip unchanged.
- Each write path empties what it should:
  - publishing, updating, archiving, concluding and deleting a listing;
  - concealing a photo;
  - changing a property's amenities;
  - suspending an agent;
  - returning listings to draft;
  - renaming a property type;
  - deactivating an amenity.
- A bump made inside a transaction waits for the commit.
- Two countries never share entries.
- Pages beyond the fifth are not cached.
- No resource in a listing payload reads the viewer.
- On the client:
  - the reference routes are served from the Nuxt cache;
  - an empty search makes at most 8 count requests.

### Left to the deployment phase

**Eviction must not reach the rate limiter.**
- **The problem:**
  - Production Redis needs a memory cap with an LRU eviction policy, or cache entries fill it.
  - The limiter's counters live in the same Redis.
  - Under cache pressure, an attacker could evict their own counters and reset their limits.
- **Why C1 does not fix it:** the fix is a separate Redis instance for the limiter, because memory caps apply per instance, not per database. That is deployment work. It is filed as drim-home#201.

## 3. Errors, statuses and drim-home-fo#28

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
- **Bounded fan-out (#28 item 2).** The empty state relaxes all amenities as one suggestion instead of one per amenity. That leaves one relaxation per filter kind (type, bedrooms, furnished, price, amenities: at most 5) plus 3 neighbourhoods, so at most 8 count requests, whatever the URL holds. (The first draft said 6; it miscounted the kinds.)
- **Sort kept (#28 item 4).** Relaxation links keep the user's sort, as the neighbour links already do.

**The rest of #28.**
- #28 item 6, the fixture-mode noise, disappears with the fixtures.
- #28 item 8, image origins in the CSP, is in Section 1.

## 4. Demo photos

The demo catalogue gets **real stock photos**, decided 2026-10-16.

**Source and licence.** Amended 2026-10-16, during execution: Pexels had paused new API keys, and the user chose Openverse.
- The source is **Openverse** (`api.openverse.org`), WordPress's open catalogue of Flickr and Wikimedia Commons images. It needs no key, and it reaches photos of real Cameroonian buildings on Commons.
- **Only licences that allow commercial use and modification:** CC0, the Public Domain Mark, CC BY and CC BY-SA.
- **What the licences ask:**
  - CC BY and CC BY-SA require the creator, the source, the licence, and a note of changes. The resized copies of CC BY-SA photos stay under CC BY-SA.
  - Candidates under CC BY or CC BY-SA without a named creator are dropped.
- **Why not Pexels:** its key issuance was paused.
- **Why not Unsplash:** its licence forbids building a "similar or competing service", which is murkier for a property site.
- **Why not Pixabay:** it needs an account key, and whether its key issuance is open could not be confirmed.
- **Credits:** `database/seeders/demo-photos/CREDITS.md` records each photo's source URL, creator and licence, and the changes made. A test fails if any photo in the folder lacks a credit, or a CC BY photo lacks its creator.

**The set.** About 80 photos, chosen to fit Douala and the seven property types:
- interiors shared by the residential types: living rooms, bedrooms, kitchens, bathrooms;
- exteriors per type: apartment blocks, houses and villas, small buildings for studios and rooms, plots of land, commercial and industrial premises.

**Curation.**
- It goes through the Openverse API, which needs no key. Anonymous calls are rate limited, so the curation scripts pace themselves.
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

## 5. Retiring the fixtures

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

## 6. Tests and CI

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
- Postgres 16 and Redis 8 as services, with PHP 8.4 and the extensions the backend's own CI uses, plus `redis`. Composer dependencies are cached.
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

## 7. Order of work

**1. Backend PR: visitor and cache (`drim-home`).**
- Proxy trust.
- The device-aware rate limits, the `public` limiter and their config.
- Redis as the cache store, in `.env.example`, `phpunit.xml` and the backend's CI.
- The catalogue cache, its invalidation and its performance tests.
- devLog and prodLog entries. prodLog lists `TRUSTED_PROXIES`, the four rate-limit variables, the two cache lifetimes, `CACHE_STORE=redis` and `php8.4-redis` as deploy steps.

**2. Backend PR: demo photos (`drim-home`).**
- `pool_key`, its migration, its guards and the `VerifyProductionSafety` check.
- The demo photo set, `CREDITS.md` and `demo:photos`.
- The demo seed creates no avatars.
- devLog and prodLog entries.

**Why two backend PRs:** the photos wait on the user's approval of the contact sheet. The cache and the throttle do not, so they need not wait.

Email links stay as they are; C2 changes them.

**3. Client PR (`drim-home-fo`).**
- `laravel()` and the visitor middleware.
- The six routes switched, with caching.
- The CSP image origin.
- Error mapping and page statuses.
- The #28 fixes.
- The fixtures retired.
- The test snapshot.
- The CI workflow and the README.

It merges after both backend PRs, and its PR body closes drim-home-fo#28. A client branch named like an open backend branch is tested against that branch (Section 6).

**What the user provides:**
- phpredis enabled in Laragon's PHP 8.4 (or approval for the plan to do it);
- the deploy key (added to the backend as a deploy key, and to the client as the secret);
- approval of the photo source (Openverse, decided 2026-10-16, after Pexels paused its keys);
- approval of the photo contact sheet before it is committed.

## Success criteria

1. Home, rent search, sale search, the empty state, the filter sheet and the listing page render from the live Laravel, locally and in CI, with no fixture files in the client repo.
2. Laravel sees the visitor, not the Nuxt server. The backend tests prove all of the following:
   - per-device budgets behind one IP;
   - the per-IP ceiling;
   - per-user limits;
   - spoofed headers ignored from untrusted addresses.
3. Real photos load on every screen the gates cover, at all six widths, with no CSP violation.
4. Error behaviour matches Section 3: 404, 503 and 429 with `Retry-After`, the out-of-range redirect, and upstream failures logged.
5. drim-home-fo#28 is closed by the client PR.
6. The client's whole suite passes in CI against a freshly seeded Laravel, and the backend suite passes in its own CI, both with Redis.
7. `VerifyProductionSafety` fails on any media row with a `pool_key`.
8. Every public read route is throttled, and the backend tests prove the `public` limiter's budgets.
9. A repeated catalogue request queries no listing, property or media table, and every write path in Section 2 empties the cache. The performance tests prove both on the Redis store.

## Open questions the plan settles first

**The guest country fence.** Locally and in CI, Laravel sees `127.0.0.1`, so a guest gets no inferred country. This should give the same unfenced catalogue the fixtures were captured from. The plan checks it before relying on it.

**The visitor context and `useRequestFetch()`.** Settled while planning: the context does not survive, so the header handoff in Section 1 is used. An e2e test proves the visitor reaches Laravel from a server-rendered page.

**How long `demo:seed` takes on a CI runner.** The plan measures it, and uses the database-dump cache if seeding dominates.

## Decisions recorded

| Decision | Reason |
|---|---|
| The Nuxt server is the only way to Laravel (a typed proxy, not a blanket route rule, not browser calls) | Keeps the backend's paths and shapes private, keeps query canonicalisation and per-route caching, and gives C2 one place to add the token |
| Tests run against a real Laravel in CI | The user's choice: realism over speed. Fixtures retire completely. |
| Guests are rate-limited per device, with a per-IP ceiling | Shared IPs, from LANs and carrier-grade NAT, must not block innocent visitors. The ceiling still stops clients that drop cookies |
| The device cookie is `__Host-drym_did`, `SameSite=Lax` | It grants nothing in C1, so it carries no CSRF risk. The prefix blocks cookie tossing from subdomains |
| CSRF defences land in C2, with the first state-changing request | They are: `SameSite=Lax` on the session cookie, no state change on `GET`, an `Origin` / `Sec-Fetch-Site` check on every state-changing request, JSON-only bodies for actions, the `__Host-` prefix, and the enforced CSP. CSRF tokens are left out: they add a dependency and little protection on top of the others |
| Real, openly licensed photos (Openverse; Pexels at first, until its keys were paused), shared through a pool with `pool_key` | Convincing demos without hundreds of thousands of files, guarded so demo data cannot reach production |
| No stock portraits as agent avatars | A real person's face must not represent a fictional agent |
| A read-only deploy key for the backend checkout | Scoped to one repository, no user account, no expiry |
| The public read routes get their own limiter, `public`, at 120 a minute | They had no throttle at all. One search page fans out into several requests, so it needs more than the signed-in baseline |
| Redis through phpredis for the cache and the limiter | A C extension and Laravel's configured client, with no new Composer dependency. The database store would put a query behind every cache read |
| The catalogue is cached in Laravel, emptied by version keys bumped after commit | Every client shares one cache, writes empty it at once, and no write needs to know which keys it affects |
| Agent details in listing payloads follow the 60-second lifetime only | Users and profiles change for reasons unrelated to the catalogue. Suspension, the safety-critical case, bumps through the bulk archive |
| Performance tests count queries, never time | Counts are deterministic; timings on CI runners are not |
