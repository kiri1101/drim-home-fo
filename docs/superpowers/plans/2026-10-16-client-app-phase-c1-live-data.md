# Phase C1 (the client on live data) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The client's three public pages run on the live Laravel API through the Nuxt server. The work also covers device-aware rate limits, a Redis catalogue cache with performance tests, real demo photos, the fixtures retired, and CI against a seeded Laravel.

**Architecture:** Three PRs, in order.
1. **Backend "visitor and cache"** (`drim-home`, branch `feat/c1-visitor-cache`). Laravel trusts `X-Forwarded-For` and `X-Device-Id` only from `TRUSTED_PROXIES`. It limits guests per device, under a per-IP ceiling. It caches the public catalogue on Redis, under version keys that writes bump after commit.
2. **Backend "demo photos"** (`drim-home`, branch `feat/c1-demo-photos`). A nullable `media.pool_key` lets about 37,500 demo media rows share 82 openly licensed photos (Openverse). `demo:photos` builds their variants with the production pipeline.
3. **Client** (`drim-home-fo`, branch `feat/c1-live-data`). `laravel()` and a visitor middleware in the Nuxt server, with the six routes switched from fixtures to Laravel. It also adds the error statuses, the drim-home-fo#28 fixes, retires the fixtures, takes the browser tests' data from a live snapshot, and runs CI against a seeded Laravel.

**Tech Stack:**
- **Backend:** Laravel 13, PHP 8.4, PostgreSQL 16, Redis (server 5.0.14 locally, 7 in CI) through phpredis 6.3.0, Pest 4.
- **Client:** Nuxt 4.6.1 (Nitro 2.13, h3 1), ofetch, Vitest (projects `unit`, `nuxt`, `e2e`), Playwright.

**Spec:** `drim-home-fo/docs/superpowers/specs/2026-10-16-client-app-phase-c1-live-data-design.md` (approved and amended 2026-10-16). Read it with this plan; section numbers below refer to it.

## Global Constraints

**Code and style**
- Backend: PHP 8.4 with `declare(strict_types=1)`, PSR-12, and explicit return types.
  - Run `vendor/bin/pint --dirty --format agent` before every backend commit.
- Client: run every npm, test and build command from **Bash** (Git Bash), never PowerShell (drim-home-fo `CLAUDE.md`).

**Dependencies**
- No new Composer or npm dependency. phpredis is a PHP extension, not a package; predis would need the user's approval.
- PrimeVue stays at exactly 4.5.5 and PrimeIcons at exactly 7.0.0. Never run `npm audit fix --force`.

**Configured values** (spec §1, §2 and §3)

| Setting | Value |
|---|---|
| `API_RATE_LIMIT_PER_MINUTE` | 60 |
| `PUBLIC_RATE_LIMIT_PER_MINUTE` | 120 |
| `API_RATE_LIMIT_PER_IP_PER_MINUTE` | 1,000 |
| `SENSITIVE_RATE_LIMIT_PER_MINUTE` | 5 |
| `TRUSTED_PROXIES` | never `*` |
| `CATALOGUE_CACHE_TTL` | 60 seconds |
| `CATALOGUE_REFERENCE_CACHE_TTL` | 3,600 seconds |
| Feed pages cached | the first 5 |
| Upstream timeout | 8 seconds (`NUXT_API_TIMEOUT_MS`, default 8000) |

- **Device cookie:** `__Host-drym_did`, a UUID v4, with `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=31536000` and no `Domain`.
- **Upstream failures:** 5xx → 502; unreachable → 503; timeout → 504; 429 passes through with Laravel's `Retry-After`.
- **Search page, rendered on the server:** 503 with `Retry-After: 30`, or 429 with Laravel's `Retry-After`.

**Invariants**
- The cache stores plain arrays and scalars only (`serializable_classes=false`). Cache tests run on the Redis store, never the array store.
- Catalogue payloads carry no viewer state.
- Never loosen a gate.
- Delete a test only where a task lists it by name (the fixture tests in Tasks C3 and C7, as spec §5 decides).

**Process**
- **Test discrimination.** Prove each new test by breaking the production line it protects, watching it fail, then restoring the line. Each task names that mutation.
- **Issues.** Every issue found while executing gets a GitHub issue immediately.
- **Merging** is the user's call. Open the PRs; never merge them.
- **Commits.** Commit after every task. Each backend PR updates `plan/changelog/devLog.md` and `plan/changelog/prodLog.md` (one entry per PR, as the existing entries do).
- **Commit messages** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. PR bodies end with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

## Review Focus

Five inputs the spec implies but no task's tests would otherwise meet. Each is pinned by a test in the task named.

1. **A malformed `X-Device-Id` from the trusted Nuxt server** (not a UUID, or with spaces). It must fall back to the IP budget rather than mint a new budget per value. Task B2: `treats a malformed device id as no device id`.
2. **`?page=abc`, `?page=0` and `?page=1`** on the feed must share one cache entry with the page-less request, as the paginator reads them all as page 1. Task B4: `shares one entry between the spellings of one search`.
3. **The same amenities in a different order** must share one cache entry. The service resolves them to a set. Task B4: same test.
4. **A `__Host-drym_did` cookie that is not one of ours** (tampered or garbage). The Nuxt server must replace it with a fresh UUID, never forward it. Task C2 (`deviceIdFrom`) and Task C3: `replaces a device id it did not issue`.
5. **A Laravel 5xx whose body is an HTML page, not JSON,** and a 429 with no `Retry-After`. These must give 502, and 429 with the search page's default of 60 seconds, never a crash or a parse error. Task C1: `upstreamError` unit tests; Task C4: `upstreamFailure` unit tests.

## Decisions made while planning (the spec is amended in the same commit as this plan)

- **The visitor travels into server-rendered `/api` calls by header, not by context.**
  - Spec §1 asked the plan to verify that `event.context` survives `useRequestFetch()`. It does not. Nitro's `onRequest` (`nitropack/dist/runtime/internal/app.mjs:47-59`) copies only `_platform` and `waitUntil` from an in-process call.
  - So the spec's fallback applies. The outer request writes the visitor into its own request headers, which `useRequestFetch()` forwards (h3 `getProxyRequestHeaders`), together with a per-process random key. The inner request believes them only with that key.
  - A visitor's own copies of those headers are stripped first.
- **`PropertyService`'s amenity `sync()` needs no explicit bump.** `update()` always calls `$property->update($data)`, and Eloquent fires `saved` even for a model with nothing dirty (`Model::save()` → `finishSave()`). The property's own event therefore covers it. Task B5 proves it with an amenity-only update.
- **The empty state makes at most 8 count requests, not 6.** Merging the per-amenity relaxations leaves one relaxation per filter kind: type, bedrooms, furnished, price, amenities. That is up to 5, plus 3 neighbourhoods. The bound now holds whatever the URL contains, which is what #28 item 2 asked for.
- **Issues filed while planning:**
  - drim-home#201: Redis eviction must not reach the rate limiter (deployment).
  - drim-home#202: deleting a photo leaves its derivatives publicly served. Task B7 adds the pooled-row guard test its fix must keep green.

## File map

**Backend PR 1, `feat/c1-visitor-cache`**

| File | Change | Responsibility |
|---|---|---|
| `config/trustedproxy.php` | create | `TRUSTED_PROXIES` → the proxies Laravel's `TrustProxies` middleware trusts |
| `config/throttle.php` | create | the four per-minute budgets |
| `config/catalogue.php` | create | the cache lifetimes and the cached-page bound |
| `app/Providers/AppServiceProvider.php` | modify | `api` / `public` / `sensitive` limiters, `visitorLimits()`, `visitorKey()`, `CatalogueCache` singleton |
| `routes/api.php` | modify | `throttle:public` on the public read group |
| `app/Services/Listing/CatalogueCache.php` | create | version keys, `remember()`, `bump()` after commit, `batch()` |
| `app/Models/Concerns/BumpsCatalogueCache.php` | create | `saved` / `deleted` → bump |
| `app/Models/{MarketActivity,Property,Media,Location,PropertyType,Amenity,AmenityCategory}.php` | modify | use the trait (reference models name their families) |
| `app/Http/Controllers/Api/V1/Listing/{ListingController,LocationController,PropertyTypeController,AmenityController}.php` | modify | serve through the cache |
| `app/Services/Admin/UserModerationService.php`, `app/Services/Listing/ListingTakedownService.php` | modify | explicit bumps after bulk statements |
| `app/Console/Commands/SeedDemoContent.php` | modify | seed inside `CatalogueCache::batch()` |
| `phpunit.xml`, `.env.example`, `.github/workflows/tests.yml` | modify | Redis databases for tests, new variables, Redis in CI |
| `tests/Feature/Security/{TrustedProxyTest,VisitorRateLimitTest}.php` | create | proxy trust and limiters |
| `tests/Feature/Performance/{RedisCacheStoreTest,CatalogueCacheTest,CatalogueInvalidationTest}.php` | create | the performance tests |

**Backend PR 2, `feat/c1-demo-photos`**

| File | Change | Responsibility |
|---|---|---|
| `database/migrations/*_add_pool_key_to_media_table.php` | create | nullable `pool_key`, no index |
| `app/Models/Media.php` | modify | `isPooled()` |
| `app/Services/Media/MediaPipeline.php` | modify | `poolVariantPath()`, `variantPath()` for pooled rows, `buildPoolVariants()`, `writeDerivatives()` takes a path resolver |
| `app/Services/Media/MediaVisibilityService.php` | modify | pooled rows: flag only, no file move |
| `app/Console/Commands/VerifyProductionSafety.php` | modify | check 8 |
| `database/seeders/Support/DemoPhotoPool.php` | create | the manifest, and `pick()` |
| `database/seeders/demo-photos/{*.jpg,manifest.json,CREDITS.md}` | create | about 80 photos, ~12 MB |
| `app/Console/Commands/BuildDemoPhotos.php` | create | `demo:photos` |
| `database/seeders/DemoContentSeeder.php` | modify | pooled photos, no avatars |
| `tests/Feature/Media/{DemoPhotoPoolTest,DemoPhotoCreditsTest}.php` | create | |

**Client PR, `feat/c1-live-data`**

| File | Change | Responsibility |
|---|---|---|
| `server/utils/upstream.ts` | create | pure error mapping and log line |
| `server/utils/laravel.ts` | create | `laravel(event, path, query?)` |
| `server/utils/visitor.ts` | create | `Visitor`, cookie and header helpers, H3 context typing |
| `server/middleware/visitor.ts` | create | the visitor, once per request |
| `server/api/**` (6 routes) | modify | call Laravel; reference data cached 10 min |
| `nuxt.config.ts` | modify | `runtimeConfig`, CSP `img-src` media origin, drop `serverAssets` |
| `app/utils/upstream-failure.ts` | create | the status and Retry-After a page needs |
| `app/pages/recherche.vue` | modify | `useRequestFetch`, status and Retry-After, out-of-range redirect, sort kept |
| `shared/utils/search-query.ts`, `shared/utils/labels.ts` | modify | one amenity relaxation, `looserSearch()`, `fixtureKeys` removed |
| `test/e2e/upstream-proxy.ts` | create | recording, failure-injecting proxy in front of Laravel |
| `test/e2e/api.test.ts` | rewrite | live Laravel, through the proxy |
| `test/browser/{searches,snapshot,global-setup}.ts` | create | the live snapshot |
| `test/browser/support.ts` and the specs | modify | counts from the snapshot |
| fixtures and their code | delete | spec §5 |
| `.github/workflows/app.yml` | rewrite | a seeded Laravel in CI |
| `README.md`, `CLAUDE.md` | modify | local setup, retired traps |

---

# Part 1: backend PR "visitor and cache" (`drim-home`)

### Task B0: phpredis in Laragon's PHP 8.4 (environment)

⚠️ **This changes the user's PHP installation. Ask the user before running Step 2.** They may prefer to do it themselves from Laragon's menu: Menu → PHP → Extensions.

**Files:** none in the repository. It changes `D:/laragon/bin/php/php-8.4.19-Win32-vs17-x64/ext/php_redis.dll` and that PHP's `php.ini`.

- [ ] **Step 1: Confirm the gap**

Run: `php -m | grep -ix redis`
Expected: no output (the extension is missing). Redis itself already answers on `127.0.0.1:6379` (Laragon, 5.0.14).

- [ ] **Step 2: Install the official Windows build** (after the user agrees)

```bash
dl="/c/Users/jtuku/AppData/Local/Temp/claude/D--laragon-www-drim-home/7e7a3585-3b0e-4ae9-bc10-49a184e38247/scratchpad/phpredis-6.3.0"
mkdir -p "$dl"
curl -fsSL -o "$dl/php_redis.zip" https://downloads.php.net/~windows/pecl/releases/redis/6.3.0/php_redis-6.3.0-8.4-ts-vs17-x64.zip
unzip -o "$dl/php_redis.zip" php_redis.dll -d "$dl"
cp "$dl/php_redis.dll" /d/laragon/bin/php/php-8.4.19-Win32-vs17-x64/ext/
ini=/d/laragon/bin/php/php-8.4.19-Win32-vs17-x64/php.ini
grep -qx 'extension=redis' "$ini" || printf '\nextension=redis\n' >> "$ini"
```

The build matches `php -v`: 8.4.19, ZTS, Visual C++ 2022 (vs17), x64.

- [ ] **Step 3: Verify the CLI loads it and reaches the server**

Run: `php -m | grep -ix redis && php -r '$r = new Redis(); var_dump($r->connect("127.0.0.1", 6379), $r->ping());'`
Expected: `redis`, then `bool(true)` and `bool(true)` (or `string(5) "+PONG"`).

- [ ] **Step 4: Restart Laragon's web server**

Use Laragon → Stop, then Start All, so the web server's PHP reads the new `php.ini`.

Run: `curl -s -o /dev/null -w '%{http_code}\n' http://drim-home.test/up`
Expected: `200`.

Nothing to commit.

---

### Task B1: Trust forwarded headers only from configured proxies

**Branch:** from `main` in `D:\laragon\www\drim-home`: `git switch -c feat/c1-visitor-cache`.

**Files:**
- Create: `config/trustedproxy.php`
- Modify: `.env.example`
- Test: `tests/Feature/Security/TrustedProxyTest.php`

**Interfaces:**
- Produces: `config('trustedproxy.proxies')`, either a comma-separated string or `null` (trust nobody). Laravel's global `TrustProxies` middleware reads it at request time (`TrustProxies::setTrustedProxyIpAddresses()`), so tests may change it with `config([...])`.

- [ ] **Step 1: Write the failing test**

Create `tests/Feature/Security/TrustedProxyTest.php`:

```php
<?php

declare(strict_types=1);

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
 * Laravel believes X-Forwarded-For only from the addresses in TRUSTED_PROXIES
 * (Phase C1, spec §1). The backend stays publicly reachable for webhooks,
 * social callbacks and the admin app; trusting every caller would let anyone
 * choose the IP that the rate limits and the guest country fence key on.
 */

beforeEach(function (): void {
    Route::get('/__probe/ip', fn (Request $request): array => ['ip' => $request->ip()]);
});

it('reads the trusted proxies from TRUSTED_PROXIES', function (): void {
    $_SERVER['TRUSTED_PROXIES'] = $_ENV['TRUSTED_PROXIES'] = '10.0.0.1,10.0.0.2';

    try {
        $this->refreshApplication();

        expect(config('trustedproxy.proxies'))->toBe('10.0.0.1,10.0.0.2');
    } finally {
        unset($_SERVER['TRUSTED_PROXIES'], $_ENV['TRUSTED_PROXIES']);
        $this->refreshApplication();
    }
});

it('trusts nobody when TRUSTED_PROXIES is empty', function (): void {
    $_SERVER['TRUSTED_PROXIES'] = $_ENV['TRUSTED_PROXIES'] = '';

    try {
        $this->refreshApplication();

        expect(config('trustedproxy.proxies'))->toBeNull();
    } finally {
        unset($_SERVER['TRUSTED_PROXIES'], $_ENV['TRUSTED_PROXIES']);
        $this->refreshApplication();
    }
});

it('honours X-Forwarded-For from a trusted proxy', function (): void {
    config(['trustedproxy.proxies' => '10.0.0.1']);

    $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.1'])
        ->withHeader('X-Forwarded-For', '203.0.113.7')
        ->getJson('/__probe/ip')
        ->assertExactJson(['ip' => '203.0.113.7']);
});

it('ignores X-Forwarded-For from any other address', function (): void {
    config(['trustedproxy.proxies' => '10.0.0.1']);

    $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.9'])
        ->withHeader('X-Forwarded-For', '203.0.113.7')
        ->getJson('/__probe/ip')
        ->assertExactJson(['ip' => '198.51.100.9']);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `php artisan test --compact tests/Feature/Security/TrustedProxyTest.php`
Expected: the first test FAILS (`null` is not `'10.0.0.1,10.0.0.2'`). The two behaviour tests pass already: they pin the middleware's behaviour, not the new config.

- [ ] **Step 3: Write the config**

Create `config/trustedproxy.php`:

```php
<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| Trusted proxies
|--------------------------------------------------------------------------
|
| The addresses allowed to tell Laravel who the visitor is, through
| X-Forwarded-For and X-Device-Id: the Nuxt server, and any reverse proxy in
| front of Laravel. Comma-separated. Laravel's TrustProxies middleware reads
| this key at request time.
|
| Never "*": the API stays publicly reachable for payment webhooks, social
| callbacks and the admin app, and trusting every caller would let anyone pick
| the IP the rate limits and the guest country fence key on (Phase C1).
|
*/

return [
    'proxies' => env('TRUSTED_PROXIES') ?: null,
];
```

Add to `.env.example`, directly after `APP_URL=http://localhost`:

```dotenv
# Addresses allowed to set X-Forwarded-For and X-Device-Id: the Nuxt server and
# any reverse proxy in front of Laravel. Comma-separated. Never "*".
TRUSTED_PROXIES=127.0.0.1
```

Add the same line to your local `.env`. Laragon's web server sees the Nuxt server as `127.0.0.1`.

- [ ] **Step 4: Run it to make sure it passes**

Run: `php artisan test --compact tests/Feature/Security/TrustedProxyTest.php`
Expected: 4 passed.

- [ ] **Step 5: Prove the tests discriminate**

1. In `config/trustedproxy.php`, return `['proxies' => null]`. The first test must FAIL. Restore the file.
2. In `bootstrap/app.php`, inside `withMiddleware`, add `$middleware->trustProxies(at: '*');`. `ignores X-Forwarded-For from any other address` must FAIL. Remove the line.

- [ ] **Step 6: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add config/trustedproxy.php .env.example tests/Feature/Security/TrustedProxyTest.php
git commit -m "feat(security): trust forwarded headers only from TRUSTED_PROXIES

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task B2: Device-aware rate limits, and a `public` limiter on every public read

**Files:**
- Create: `config/throttle.php`
- Modify: `app/Providers/AppServiceProvider.php` (`configureRateLimiting()` and two new private methods)
- Modify: `routes/api.php` (the public read group)
- Modify: `.env.example`
- Test: `tests/Feature/Security/VisitorRateLimitTest.php`

**Interfaces:**
- Consumes: `config('trustedproxy.proxies')` (Task B1); `Request::isFromTrustedProxy()`.
- Produces:
  - named limiters `api`, `public` and `sensitive`;
  - config keys `throttle.api_per_minute`, `throttle.public_per_minute`, `throttle.per_ip_per_minute` and `throttle.sensitive_per_minute`;
  - limiter keys `user:{id}`, `device:{uuid}`, `guest:{ip}` and `ceiling:{ip}`.

`X-Device-Id` is sent by the Nuxt server, never by a browser, so `config/cors.php` does not change (the CORS header invariant applies only to browser request headers).

- [ ] **Step 1: Write the failing test**

Create `tests/Feature/Security/VisitorRateLimitTest.php`:

```php
<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

/*
 * Guests are limited per device, behind a per-IP ceiling (Phase C1, spec §1).
 * A LAN or a carrier-grade NAT puts many people behind one address, and one
 * busy device must not lock the rest out. The device id is sent by the Nuxt
 * server as X-Device-Id and believed only from a trusted proxy.
 *
 * Budgets are shrunk per test so a limit is reached in a handful of requests.
 */

beforeEach(function (): void {
    config([
        'trustedproxy.proxies' => '127.0.0.1',
        'throttle.public_per_minute' => 3,
        'throttle.api_per_minute' => 2,
        'throttle.per_ip_per_minute' => 5,
    ]);
});

/** One public read, sent the way the Nuxt server sends it. */
function publicReadAs(string $deviceId, string $remoteAddr = '127.0.0.1'): TestResponse
{
    return test()
        ->withServerVariables(['REMOTE_ADDR' => $remoteAddr])
        ->withHeader('X-Device-Id', $deviceId)
        ->getJson('/api/v1/property-types');
}

it('gives two devices behind one address separate budgets', function (): void {
    $busy = (string) Str::uuid();

    foreach (range(1, 3) as $attempt) {
        publicReadAs($busy)->assertOk();
    }

    publicReadAs($busy)->assertTooManyRequests();
    publicReadAs((string) Str::uuid())->assertOk();
});

it('still stops a client that changes its device id on every request', function (): void {
    foreach (range(1, 5) as $attempt) {
        publicReadAs((string) Str::uuid())->assertOk();
    }

    publicReadAs((string) Str::uuid())->assertTooManyRequests();
});

it('ignores X-Device-Id from an address that is not a trusted proxy', function (): void {
    foreach (range(1, 3) as $attempt) {
        publicReadAs((string) Str::uuid(), '198.51.100.9')->assertOk();
    }

    publicReadAs((string) Str::uuid(), '198.51.100.9')->assertTooManyRequests();
});

it('treats a malformed device id as no device id', function (): void {
    foreach (['not-a-uuid-1', 'not-a-uuid-2', ' '.Str::uuid()] as $garbage) {
        publicReadAs($garbage)->assertOk();
    }

    publicReadAs('not-a-uuid-4')->assertTooManyRequests();
});

it('counts one device whatever the case of its id', function (): void {
    $device = (string) Str::uuid();

    publicReadAs($device)->assertOk();
    publicReadAs(Str::upper($device))->assertOk();
    publicReadAs($device)->assertOk();

    publicReadAs(Str::upper($device))->assertTooManyRequests();
});

it('limits a signed-in user per account, not per address', function (): void {
    [$first, $second] = User::factory()->count(2)->create()->all();

    foreach (range(1, 2) as $attempt) {
        $this->actingAs($first, 'sanctum')->getJson('/api/v1/auth/me')->assertOk();
    }

    $this->actingAs($first, 'sanctum')->getJson('/api/v1/auth/me')->assertTooManyRequests();
    $this->actingAs($second, 'sanctum')->getJson('/api/v1/auth/me')->assertOk();
});

it('throttles every public read with the public limiter', function (string $path): void {
    $this->getJson(str_replace('{uuid}', (string) Str::uuid(), $path))
        ->assertHeader('X-RateLimit-Limit', '3');
})->with([
    '/api/v1/property-types',
    '/api/v1/amenities',
    '/api/v1/locations/tree',
    '/api/v1/locations',
    '/api/v1/locations/{uuid}',
    '/api/v1/plans',
    '/api/v1/listings/map',
    '/api/v1/listings',
    '/api/v1/listings/{uuid}',
    '/api/v1/agents/{uuid}',
    '/api/v1/agents/{uuid}/listings',
    '/api/v1/agents/{uuid}/reviews',
    '/api/v1/trust-scores/{uuid}',
]);
```

The `{uuid}` routes answer 404 for a random id. The throttle headers are still stamped, because Laravel's routing pipeline turns the binding's exception into a response inside each middleware layer.

- [ ] **Step 2: Run it to make sure it fails**

Run: `php artisan test --compact tests/Feature/Security/VisitorRateLimitTest.php`
Expected: FAIL. Unknown config keys give a limit of 0, the public routes carry no `X-RateLimit-Limit` header, and the device and ceiling tests fail.

- [ ] **Step 3: Write the config**

Create `config/throttle.php`:

```php
<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| Rate limits
|--------------------------------------------------------------------------
|
| Requests per minute for the named limiters in AppServiceProvider. Guests
| are counted per device (the X-Device-Id the Nuxt server sends), signed-in
| users per account, and every request also per IP, against
| `per_ip_per_minute`.
|
| `public` is higher than `api` because one search page fans out into its
| feed, its map and up to eight counts. The IP ceiling is a starting value:
| how many people share one address on MTN or Orange data in Douala is
| unknown until real traffic says so. CI raises every value, because all of
| its browser tests come from one machine.
|
*/

return [
    'api_per_minute' => (int) env('API_RATE_LIMIT_PER_MINUTE', 60),
    'public_per_minute' => (int) env('PUBLIC_RATE_LIMIT_PER_MINUTE', 120),
    'per_ip_per_minute' => (int) env('API_RATE_LIMIT_PER_IP_PER_MINUTE', 1000),
    'sensitive_per_minute' => (int) env('SENSITIVE_RATE_LIMIT_PER_MINUTE', 5),
];
```

Add to `.env.example`, after `TRUSTED_PROXIES`:

```dotenv
# Rate limits, in requests per minute (config/throttle.php). CI raises them.
API_RATE_LIMIT_PER_MINUTE=60
PUBLIC_RATE_LIMIT_PER_MINUTE=120
API_RATE_LIMIT_PER_IP_PER_MINUTE=1000
SENSITIVE_RATE_LIMIT_PER_MINUTE=5
```

- [ ] **Step 4: Rewrite the `api` and `sensitive` limiters, and add `public`**

In `app/Providers/AppServiceProvider.php`, replace the first two lines of `configureRateLimiting()`:

```php
        RateLimiter::for('api', fn (Request $request) => Limit::perMinute(60)->by((string) ($request->user()?->id ?? $request->ip())));

        RateLimiter::for('sensitive', fn (Request $request) => Limit::perMinute(5)->by((string) ($request->user()?->id ?? $request->ip())));
```

with:

```php
        RateLimiter::for('api', fn (Request $request): array => $this->visitorLimits($request, (int) config('throttle.api_per_minute')));

        // Every unauthenticated read: reference data, plans, listings, agents (Phase C1).
        RateLimiter::for('public', fn (Request $request): array => $this->visitorLimits($request, (int) config('throttle.public_per_minute')));

        RateLimiter::for('sensitive', fn (Request $request) => Limit::perMinute((int) config('throttle.sensitive_per_minute'))->by((string) ($request->user()?->id ?? $request->ip())));
```

Add these two methods directly after `configureRateLimiting()`:

```php
    /**
     * One visitor's budget, under the per-IP ceiling (Phase C1, spec §1).
     *
     * A whole LAN, or thousands of phones behind a carrier-grade NAT, can share
     * one public IP, so a guest is limited per device rather than per address.
     * The ceiling still stops a client that drops cookies, which would
     * otherwise get a fresh device id, and a fresh budget, on every request.
     *
     * ThrottleRequests reports the X-RateLimit-* headers of whichever limit
     * has the fewest attempts left (corrected during execution: order does not
     * matter), so a visitor sees the budget that will stop them first.
     *
     * @return list<Limit>
     */
    private function visitorLimits(Request $request, int $perMinute): array
    {
        return [
            Limit::perMinute((int) config('throttle.per_ip_per_minute'))->by('ceiling:'.$request->ip()),
            Limit::perMinute($perMinute)->by($this->visitorKey($request)),
        ];
    }

    /**
     * Who the visitor is, for rate limiting: the signed-in user, else the
     * device the Nuxt server vouches for, else the address.
     *
     * X-Device-Id is believed only from a trusted proxy (TRUSTED_PROXIES), and
     * only as a UUID. Anything else falls back to the address, so a caller can
     * mint budgets neither by inventing ids nor by sending garbage.
     */
    private function visitorKey(Request $request): string
    {
        $user = $request->user();

        if ($user !== null) {
            return 'user:'.$user->getAuthIdentifier();
        }

        $device = $request->header('X-Device-Id');

        if ($request->isFromTrustedProxy() && is_string($device) && Str::isUuid($device)) {
            return 'device:'.Str::lower($device);
        }

        return 'guest:'.$request->ip();
    }
```

`Limit`, `Request`, `RateLimiter` and `Str` are already imported in this file.

- [ ] **Step 5: Throttle the public read group**

In `routes/api.php`, wrap everything from the comment `// Public reference data` through `Route::get('/trust-scores/{user}', [TrustScoreController::class, 'show']);` in a group. The route lines themselves stay as they are:

```php
    /*
     * Public reads. Unthrottled until Phase C1, although each one is an
     * anonymous query a scraper can repeat. `public` limits per device under a
     * per-IP ceiling (AppServiceProvider::visitorLimits()).
     */
    Route::middleware('throttle:public')->group(function () {
        // Public reference data
        Route::get('/property-types', [PropertyTypeController::class, 'index']);
        Route::get('/amenities', [AmenityController::class, 'index']);
        Route::get('/locations/tree', [LocationController::class, 'tree']);
        Route::get('/locations', [LocationController::class, 'index']);
        Route::get('/locations/{location}', [LocationController::class, 'show']);

        // Public pricing: plans on sale and their enforced entitlements (#132)
        Route::get('/plans', [PlanController::class, 'index']);

        // Public listings (browse, search & map)
        Route::get('/listings/map', [ListingController::class, 'map']);
        Route::get('/listings', [ListingController::class, 'index']);
        Route::get('/listings/{listing}', [ListingController::class, 'show']);

        // Public: Agent profile, their live listings, reviews & trust scores
        Route::get('/agents/{user}', [PublicAgentController::class, 'show']);
        Route::get('/agents/{user}/listings', [PublicAgentController::class, 'listings']);
        Route::get('/agents/{user}/reviews', [ReviewController::class, 'agentReviews']);
        Route::get('/trust-scores/{user}', [TrustScoreController::class, 'show']);
    });
```

Before editing, copy the current lines from the file rather than from this plan, in case they have moved. Then run `php artisan route:list --path=api/v1/listings`. Expected: the three public listing routes show `throttle:public`, and the agent routes (`POST /listings` …) do not.

- [ ] **Step 6: Run the new and the existing limiter tests**

Run: `php artisan test --compact tests/Feature/Security/VisitorRateLimitTest.php tests/Feature/Security/RateLimitTest.php`
Expected: all pass. `applies the 60/min baseline limiter to authenticated requests` still reads `60`, because the visitor's limit is last.

- [ ] **Step 7: Prove the tests discriminate** (restore each change after watching it fail)

| Mutation | Test that must FAIL |
|---|---|
| In `visitorKey()`, return `'guest:'.$request->ip()` straight away | `gives two devices behind one address separate budgets` |
| Drop the ceiling from `visitorLimits()` | `still stops a client that changes its device id on every request` |
| Remove `$request->isFromTrustedProxy() &&` | `ignores X-Device-Id from an address that is not a trusted proxy` |
| Remove `&& Str::isUuid($device)` | `treats a malformed device id as no device id` |
| Replace `Str::lower($device)` with `$device` | `counts one device whatever the case of its id` |
| Remove the `$user !== null` branch | `limits a signed-in user per account, not per address` |
| Remove `->middleware('throttle:public')` | every case of `throttles every public read with the public limiter` |
| Remove the visitor limit from `visitorLimits()` (corrected during execution: header order does not matter, Laravel keeps the limit with the fewest attempts left) | `applies the 60/min baseline limiter…` in `RateLimitTest` (header becomes 1000) |

- [ ] **Step 8: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add config/throttle.php app/Providers/AppServiceProvider.php routes/api.php .env.example tests/Feature/Security/VisitorRateLimitTest.php
git commit -m "feat(security): limit guests per device under a per-IP ceiling; throttle the public reads

The public read routes had no throttle. A new public limiter (120/min) and the
reworked api limiter (60/min) key a guest by the X-Device-Id the Nuxt server
vouches for, with a 1,000/min per-IP ceiling for clients that drop cookies.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task B3: Redis as the cache store and the rate limiter's store

**Files:**
- Modify: `.env.example` (`CACHE_STORE=redis`)
- Modify: `phpunit.xml` (Redis databases of their own)
- Modify: `.github/workflows/tests.yml` (Redis service and extension)
- Modify (local, not committed): `.env`
- Test: `tests/Feature/Performance/RedisCacheStoreTest.php`

**Interfaces:**
- Consumes: phpredis (Task B0).
- Produces: in tests, `config(['cache.default' => 'redis'])` gives a real Redis store on database 15, which `Cache::flush()` may wipe.

Why not `$middleware->throttleWithRedis()`: it talks to Redis directly, outside the cache store. Every throttled test in the suite would then share counters across tests on a live Redis. The cache-backed limiter on the Redis store gives production the same storage, and keeps tests on the array store that `Pest.php` flushes.

- [ ] **Step 1: Write the failing test**

Create `tests/Feature/Performance/RedisCacheStoreTest.php`:

```php
<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Cache;

/*
 * The cache and the rate limiter run on Redis from Phase C1 (spec §2). These
 * tests use the real store, never the array store: only a store that
 * serializes shows what survives the round trip (serializable_classes=false).
 */

beforeEach(function (): void {
    config(['cache.default' => 'redis']);
    Cache::flush();
});

it('reaches Redis through phpredis, on a database of its own', function (): void {
    expect(extension_loaded('redis'))->toBeTrue()
        ->and(config('database.redis.client'))->toBe('phpredis')
        ->and((string) config('database.redis.cache.database'))->toBe('15')
        ->and((string) config('database.redis.default.database'))->toBe('14');

    Cache::put('probe', ['a' => 1], 60);

    expect(Cache::get('probe'))->toBe(['a' => 1]);
});

it('never brings an object back, which is why the catalogue caches arrays', function (): void {
    Cache::put('probe', new ArrayObject([1]), 60);

    expect(Cache::get('probe'))->toBeInstanceOf(__PHP_Incomplete_Class::class);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `php artisan test --compact tests/Feature/Performance/RedisCacheStoreTest.php`
Expected: the first test FAILS on the database index (`'1'` is not `'15'`).

⚠️ Until Step 3, `Cache::flush()` wipes Redis database 1, your local cache. That is harmless for a dev cache, but do Step 3 before running the suite again.

- [ ] **Step 3: Give tests their own Redis databases**

In `phpunit.xml`, after `<env name="CACHE_STORE" value="array"/>`, add:

```xml
        <!-- Redis databases of their own, so a test's flush never wipes a developer's cache (Phase C1). -->
        <env name="REDIS_DB" value="14"/>
        <env name="REDIS_CACHE_DB" value="15"/>
```

`CACHE_STORE` stays `array` for the suite. Only the tests that prove the Redis behaviour switch to it, and the global `Pest.php` flush keeps resetting the limiter between tests.

- [ ] **Step 4: Switch the application's store**

In `.env.example`, change `CACHE_STORE=database` to:

```dotenv
# Redis since Phase C1: the catalogue cache and the rate limiter. Needs phpredis.
CACHE_STORE=redis
```

In your local `.env`, set `CACHE_STORE=redis`, then run `php artisan config:clear`.

- [ ] **Step 5: Give the backend's CI a Redis**

In `.github/workflows/tests.yml`, job `tests`:

1. Under `services:`, after the `postgres` service, add:

```yaml
      redis:
        image: redis:8
        ports:
          - 6379:6379
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
```

2. Under the job's `env:`, after `DB_PASSWORD: postgres`, add:

```yaml
      REDIS_HOST: 127.0.0.1
      REDIS_PORT: 6379
```

3. In the `Setup PHP` step, extend the comment and the list:

```yaml
          # gd → UploadedFile::fake()->image(); bcmath → PaymentService bccomp;
          # pdo_pgsql/pgsql → Postgres test DB; intl → libphonenumber region maps;
          # simplexml → aws/aws-sdk-php (S3 filesystem driver);
          # redis → the cache and rate-limiter store (Phase C1).
          extensions: mbstring, dom, fileinfo, curl, zip, bcmath, gd, intl, openssl, pdo, pdo_pgsql, pgsql, simplexml, redis
```

- [ ] **Step 6: Run the tests, then the whole suite**

Run: `php artisan test --compact tests/Feature/Performance/RedisCacheStoreTest.php`
Expected: 2 passed.

Run: `php artisan test --compact`
Expected: all green. The suite still uses the array store.

- [ ] **Step 7: Prove the tests discriminate**

1. Remove the two `<env>` lines from `phpunit.xml`. The first test must FAIL. Restore them.
2. In `config/cache.php`, set `'serializable_classes' => true`. The second test must FAIL. Restore it.

- [ ] **Step 8: Commit**

```bash
git add phpunit.xml .env.example .github/workflows/tests.yml tests/Feature/Performance/RedisCacheStoreTest.php
git commit -m "chore(cache): Redis as the cache and rate-limiter store

phpredis, no new Composer dependency. Tests get Redis databases 14/15 of
their own; CI gets a redis:8 service and the extension.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task B4: The catalogue cache, and the public reads served through it

**Files:**
- Create: `config/catalogue.php`
- Create: `app/Services/Listing/CatalogueCache.php`
- Modify: `app/Providers/AppServiceProvider.php` (`register()`: singleton)
- Modify: `app/Http/Controllers/Api/V1/Listing/ListingController.php` (`map`, `index`, `show`, constructor)
- Modify: `app/Http/Controllers/Api/V1/Listing/LocationController.php` (`tree`)
- Modify: `app/Http/Controllers/Api/V1/Listing/PropertyTypeController.php` (`index`)
- Modify: `app/Http/Controllers/Api/V1/Listing/AmenityController.php` (`index`)
- Modify: `.env.example`
- Test: `tests/Feature/Performance/CatalogueCacheTest.php`

**Interfaces:**
- Produces, for Task B5 and later:
  - `CatalogueCache::LISTINGS = 'listings'` and `CatalogueCache::REFERENCE = 'reference'`;
  - `remember(string $family, string $name, array $parts, Closure $build): array`;
  - `bump(string $family): void`, which runs after commit;
  - `batch(Closure $work): mixed`;
  - `version(string $family): int`.

  It is bound as a singleton, so `batch()` state is shared.

- [ ] **Step 1: Write the failing test**

Create `tests/Feature/Performance/CatalogueCacheTest.php`:

```php
<?php

declare(strict_types=1);

use App\Enums\MarketActivityStatus;
use App\Models\Amenity;
use App\Models\Country;
use App\Models\MarketActivity;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/*
 * The public catalogue is cached in Laravel (Phase C1, spec §2). These tests
 * count queries rather than time requests: a count is the same on every
 * machine, while a timing on a CI runner is noise.
 *
 * They run on Redis, the store production uses. The array store keeps PHP
 * objects in memory, so a payload that is not a plain array would pass there
 * and break in production (serializable_classes=false).
 */

beforeEach(function (): void {
    config(['cache.default' => 'redis']);
    Cache::flush();
});

/**
 * Every SQL statement a request runs.
 *
 * @return list<string>
 */
function sqlDuring(Closure $request): array
{
    DB::flushQueryLog();
    DB::enableQueryLog();
    $request();
    $queries = array_column(DB::getQueryLog(), 'query');
    DB::disableQueryLog();

    return array_values($queries);
}

/**
 * The statements that read the catalogue's own tables. Validation's indexed
 * existence checks on locations, property types and amenities still run on a
 * cache hit, so they are left out.
 *
 * @param  list<string>  $queries
 * @return list<string>
 */
function catalogueReads(array $queries): array
{
    return array_values(array_filter(
        $queries,
        static fn (string $sql): bool => (bool) preg_match('/"(market_activities|properties|media)"/', $sql),
    ));
}

it('serves a repeated feed, map, tree and reference list without a single query', function (string $url): void {
    MarketActivity::factory()->active()->count(3)->create();
    Amenity::factory()->create();

    $first = $this->getJson($url)->assertOk()->json();

    expect(sqlDuring(fn () => $this->getJson($url)->assertOk()->assertExactJson($first)))->toBe([]);
})->with([
    'feed' => '/api/v1/listings?type=rent',
    'map' => '/api/v1/listings/map?type=rent',
    'tree' => '/api/v1/locations/tree',
    'property types' => '/api/v1/property-types',
    'amenities' => '/api/v1/amenities',
]);

it('serves a repeated listing with only its route-binding query', function (): void {
    $listing = MarketActivity::factory()->active()->create();
    $url = "/api/v1/listings/{$listing->uuid}";

    $first = $this->getJson($url)->assertOk()->json();
    $queries = sqlDuring(fn () => $this->getJson($url)->assertOk()->assertExactJson($first));

    expect($queries)->toHaveCount(1)
        ->and($queries[0])->toContain('"market_activities"');
});

it('answers 404 at once for a cached listing that leaves the market', function (): void {
    $listing = MarketActivity::factory()->active()->create();
    $this->getJson("/api/v1/listings/{$listing->uuid}")->assertOk();

    // Raw, so no model event empties the cache: only the binding can notice.
    DB::table('market_activities')->where('id', $listing->id)->update(['status' => MarketActivityStatus::ARCHIVED->value]);

    $this->getJson("/api/v1/listings/{$listing->uuid}")->assertNotFound();
});

it('keeps each fenced country apart', function (): void {
    $gabon = Country::where('iso_code', 'GA')->firstOrFail();
    $inCameroon = MarketActivity::factory()->active()->create();
    $inGabon = MarketActivity::factory()->active()->inCountry($gabon)->create();

    $cameroonian = User::factory()->create();
    $gabonese = User::factory()->create();
    $gabonese->profile->forceFill(['country_id' => $gabon->id])->save();

    $idsSeenBy = fn (User $user): array => array_column(
        $this->actingAs($user, 'sanctum')->getJson('/api/v1/listings')->assertOk()->json('data'),
        'id',
    );

    expect($idsSeenBy($cameroonian))->toBe([$inCameroon->uuid])
        ->and($idsSeenBy($gabonese))->toBe([$inGabon->uuid]);
});

it('shares one entry between the spellings of one search', function (): void {
    [$pool, $parking] = Amenity::factory()->count(2)->create()->all();
    MarketActivity::factory()->active()->create();

    $this->getJson("/api/v1/listings?type=rent&amenity_ids[]={$pool->uuid}&amenity_ids[]={$parking->uuid}")->assertOk();

    foreach ([
        "/api/v1/listings?amenity_ids[]={$parking->uuid}&amenity_ids[]={$pool->uuid}&type=rent",
        "/api/v1/listings?type=rent&amenity_ids[]={$pool->uuid}&amenity_ids[]={$parking->uuid}&page=1",
        "/api/v1/listings?type=rent&amenity_ids[]={$pool->uuid}&amenity_ids[]={$parking->uuid}&page=abc",
        "/api/v1/listings?type=rent&amenity_ids[]={$pool->uuid}&amenity_ids[]={$parking->uuid}&page=0",
    ] as $spelling) {
        expect(catalogueReads(sqlDuring(fn () => $this->getJson($spelling)->assertOk())))
            ->toBe([], "{$spelling} missed the cache");
    }
});

it('caches the first five pages of a feed and no deeper', function (): void {
    MarketActivity::factory()->active()->count(7)->create();

    foreach ([5 => true, 6 => false] as $page => $cached) {
        $url = "/api/v1/listings?type=rent&per_page=1&page={$page}";
        $this->getJson($url)->assertOk();

        $reads = catalogueReads(sqlDuring(fn () => $this->getJson($url)->assertOk()));

        $cached
            ? expect($reads)->toBe([], "page {$page} should be cached")
            : expect($reads)->not->toBe([], "page {$page} should not be cached");
    }
});

it('caches nothing when the lifetime is zero', function (): void {
    config(['catalogue.cache.ttl' => 0]);
    MarketActivity::factory()->active()->create();

    $this->getJson('/api/v1/listings')->assertOk();

    expect(catalogueReads(sqlDuring(fn () => $this->getJson('/api/v1/listings')->assertOk())))->not->toBe([]);
});

it('builds listing payloads only from resources that never read the viewer', function (string $resource): void {
    $source = (string) file_get_contents(app_path("Http/Resources/V1/{$resource}.php"));

    expect($source)->not->toMatch(
        '/\$request->user\(|auth\(|Auth::|Gate::|->can\(/',
        "{$resource} reads the signed-in user: one cached entry would show one viewer's state to another",
    );
})->with([
    'MarketActivityResource', 'PropertyResource', 'PublicUserResource', 'MediaResource', 'LocationResource',
    'PropertyTypeResource', 'AmenityResource', 'AmenityCategoryResource', 'CurrencyResource',
]);
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `php artisan test --compact tests/Feature/Performance/CatalogueCacheTest.php`
Expected: FAIL. Repeated requests run their queries again. The viewer sweep and `answers 404 at once…` already pass: they pin invariants that the cache must not break.

- [ ] **Step 3: Write the config**

Create `config/catalogue.php`:

```php
<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| Public catalogue cache
|--------------------------------------------------------------------------
|
| How long the public catalogue stays in the cache (App\Services\Listing\
| CatalogueCache). Writes empty it at once through version keys, so a
| lifetime only bounds what nothing invalidates: an agent's name, avatar and
| trust score inside listing payloads (Phase C1, spec §2).
|
| Zero turns caching off, which helps when debugging.
|
*/

return [
    'cache' => [
        // The feed, the map, single listings and the location tree (its counts move with every listing).
        'ttl' => (int) env('CATALOGUE_CACHE_TTL', 60),

        // Property types and amenities.
        'reference_ttl' => (int) env('CATALOGUE_REFERENCE_CACHE_TTL', 3600),

        // Deeper feed pages are rare; leaving them out bounds how many entries one search can create.
        'max_page' => 5,
    ],
];
```

Add to `.env.example`, after `CACHE_STORE=redis`:

```dotenv
# The public catalogue cache, in seconds (config/catalogue.php). 0 turns it off.
CATALOGUE_CACHE_TTL=60
CATALOGUE_REFERENCE_CACHE_TTL=3600
```

- [ ] **Step 4: Write `CatalogueCache`**

Create `app/Services/Listing/CatalogueCache.php`:

```php
<?php

declare(strict_types=1);

namespace App\Services\Listing;

use Closure;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * The public catalogue's cache (Phase C1, spec §2).
 *
 * ## Version keys, not deletion
 *
 * Every entry's key carries its family's version. Emptying a family is one
 * increment: the old entries become unreachable and expire on their own. A
 * write cannot delete entries one by one, because it cannot know every key it
 * affects, such as every filter combination a listing appears in.
 *
 * ## Families
 *
 * - `listings`: the feed, the map, single listings and the location tree, whose
 *   counts move with every listing. Short-lived (`catalogue.cache.ttl`).
 * - `reference`: property types and amenities. Long-lived
 *   (`catalogue.cache.reference_ttl`).
 *
 * ## Invariants
 *
 * - Values are plain arrays, never models or resources: `serializable_classes`
 *   is false, so an object would come back as an incomplete class.
 * - Payloads carry no viewer state, so one entry serves every caller. The
 *   fenced country is part of the key wherever the payload depends on it.
 * - A bump waits for the transaction to commit. Otherwise a request arriving in
 *   between would rebuild the entry from the old rows and keep it for the whole
 *   lifetime.
 */
class CatalogueCache
{
    public const LISTINGS = 'listings';

    public const REFERENCE = 'reference';

    /**
     * Families whose bumps {@see self::batch()} is holding back, or null outside a batch.
     *
     * @var array<string, true>|null
     */
    private ?array $deferred = null;

    /**
     * The cached payload, or a fresh one, built and kept.
     *
     * @param  self::LISTINGS|self::REFERENCE  $family
     * @param  array<string, mixed>  $parts  everything the payload depends on
     * @param  Closure(): array<array-key, mixed>  $build
     * @return array<array-key, mixed>
     */
    public function remember(string $family, string $name, array $parts, Closure $build): array
    {
        $ttl = (int) config($family === self::REFERENCE ? 'catalogue.cache.reference_ttl' : 'catalogue.cache.ttl');

        if ($ttl <= 0) {
            return $build();
        }

        return Cache::remember($this->key($family, $name, $parts), $ttl, $build);
    }

    /**
     * Empty a family once the current transaction commits, or at once outside one.
     *
     * @param  self::LISTINGS|self::REFERENCE  $family
     */
    public function bump(string $family): void
    {
        if ($this->deferred !== null) {
            $this->deferred[$family] = true;

            return;
        }

        DB::afterCommit(function () use ($family): void {
            $this->version($family);
            Cache::increment($this->versionKey($family));
        });
    }

    /**
     * Run bulk work with one bump per family at the end, not one per row.
     *
     * The demo seed creates tens of thousands of rows. A bump per row would be
     * a Redis round trip each, for entries nobody can have cached yet.
     *
     * @template T
     *
     * @param  Closure(): T  $work
     * @return T
     */
    public function batch(Closure $work): mixed
    {
        if ($this->deferred !== null) {
            return $work();
        }

        $this->deferred = [];

        try {
            return $work();
        } finally {
            $families = array_keys($this->deferred);
            $this->deferred = null;

            foreach ($families as $family) {
                $this->bump($family);
            }
        }
    }

    /**
     * The family's current version.
     *
     * Seeded from the clock rather than from 0. If Redis ever drops the key
     * (eviction, a manual delete), counting again from 0 could land on a
     * version whose entries are still alive.
     *
     * @param  self::LISTINGS|self::REFERENCE  $family
     */
    public function version(string $family): int
    {
        $key = $this->versionKey($family);
        $version = Cache::get($key);

        if ($version === null) {
            Cache::add($key, (int) floor(microtime(true) * 1000));
            $version = Cache::get($key);
        }

        return (int) $version;
    }

    /**
     * @param  array<string, mixed>  $parts
     */
    private function key(string $family, string $name, array $parts): string
    {
        $fingerprint = hash('xxh128', json_encode(self::canonical($parts), JSON_THROW_ON_ERROR));

        return "catalogue:{$family}:v{$this->version($family)}:{$name}:{$fingerprint}";
    }

    /**
     * One request in a single spelling: keys sorted at every level, lists
     * sorted and de-duplicated. So `?a=1&b=2` and `?b=2&a=1` share an entry,
     * and so do two orders of the same amenities, which the service resolves
     * to a set anyway.
     *
     * @param  array<array-key, mixed>  $parts
     * @return array<array-key, mixed>
     */
    private static function canonical(array $parts): array
    {
        if (array_is_list($parts)) {
            $parts = array_values(array_unique($parts, SORT_REGULAR));
            sort($parts);

            return $parts;
        }

        ksort($parts);

        return array_map(
            static fn (mixed $value): mixed => is_array($value) ? self::canonical($value) : $value,
            $parts,
        );
    }

    private function versionKey(string $family): string
    {
        return "catalogue:{$family}:version";
    }
}
```

In `app/Providers/AppServiceProvider.php`, `register()`, after `$this->app->singleton(FeatureGateService::class);`, add:

```php
        // One instance per request: CatalogueCache::batch() holds its state.
        $this->app->singleton(CatalogueCache::class);
```

Then add `use App\Services\Listing\CatalogueCache;` to the imports.

- [ ] **Step 5: Serve the listing routes through the cache**

In `ListingController.php`:
- Add imports `use App\Services\Listing\CatalogueCache;` and `use Illuminate\Pagination\Paginator;`.
- Add `private CatalogueCache $catalogue,` as the last constructor parameter.
- Replace `map()`, `index()` and `show()` with:

```php
    /**
     * Lightweight pin data for map rendering (public).
     *
     * Cached per filter set and fenced country. The JSON round trip turns the
     * pins, which carry a resolved MediaResource, into plain arrays: the only
     * values the cache may hold.
     */
    public function map(MapListingRequest $request): JsonResponse
    {
        $filters = $request->validated();
        $countryId = $this->resolveGeoFenceCountryId($request, $this->countryInference);

        return response()->json($this->catalogue->remember(
            CatalogueCache::LISTINGS,
            'map',
            ['filters' => $filters, 'country' => $countryId],
            fn (): array => response()->json($this->listingService->mapPins($filters, $countryId))->getData(true),
        ));
    }

    /**
     * Browse active listings (public).
     *
     * The first `catalogue.cache.max_page` pages are cached per filter set,
     * page and fenced country. Deeper pages are rare and stay uncached, which
     * bounds how many entries one search can create. The page is resolved the
     * way the paginator resolves it, so `?page=abc` and `?page=1` share an entry.
     */
    public function index(SearchListingRequest $request): JsonResponse
    {
        $filters = $request->validated();
        $countryId = $this->resolveGeoFenceCountryId($request, $this->countryInference);
        $page = Paginator::resolveCurrentPage();
        $search = fn (): array => MarketActivityResource::collection(
            $this->listingService->search($filters, $countryId),
        )->response()->getData(true);

        if ($page > (int) config('catalogue.cache.max_page')) {
            return response()->json($search());
        }

        return response()->json($this->catalogue->remember(
            CatalogueCache::LISTINGS,
            'search',
            ['filters' => $filters, 'country' => $countryId, 'page' => $page],
            $search,
        ));
    }

    /**
     * Show a single listing (public, must be active).
     *
     * Cached per listing. The route binding still loads the row on every
     * request, so a listing that leaves ACTIVE answers 404 at once, even while
     * its payload is cached.
     *
     * Every collection here is ordered explicitly, because without an ORDER BY
     * PostgreSQL returns rows in whatever order the plan produces — which can
     * change with table size, so a gallery or amenity list captured at 50 rows
     * could reorder at 5,000. Galleries lead with the agent's chosen cover
     * (`is_primary`), then follow their display position, with `id` as the final
     * tiebreaker; concealed rows are moderated images and never ship (#113).
     *
     * The ordering lives in these load closures rather than on
     * `Property::media()`: an ordered relation breaks a plain `->count()` on it
     * under PostgreSQL ("must appear in the GROUP BY clause").
     *
     * The agent's profile is loaded so the agent card can show the agency and
     * avatar; without it PublicUserResource omits `profile` entirely.
     */
    public function show(MarketActivity $listing): JsonResponse
    {
        if ($listing->status !== MarketActivityStatus::ACTIVE) {
            abort(404);
        }

        return response()->json($this->catalogue->remember(
            CatalogueCache::LISTINGS,
            'listing',
            ['id' => $listing->id],
            function () use ($listing): array {
                $visibleInDisplayOrder = fn (MorphMany $media): MorphMany => $media
                    ->whereNull('concealed_at')
                    ->orderByDesc('is_primary')
                    ->orderBy('order')
                    ->orderBy('id');

                $listing->load([
                    'property.propertyType',
                    'property.location',
                    'property.amenities' => fn (BelongsToMany $amenities): BelongsToMany => $amenities->orderBy('amenities.name'),
                    'property.media' => $visibleInDisplayOrder,
                    'user.trustScore',
                    'user.profile.avatarMedia',
                    'user.profile.country',
                    'media' => $visibleInDisplayOrder,
                    'currency',
                    'country',
                ]);

                return response()->json(['data' => new MarketActivityResource($listing)])->getData(true);
            },
        ));
    }
```

- [ ] **Step 6: Serve the tree and the reference lists through the cache**

In `LocationController.php`, add `use App\Services\Listing\CatalogueCache;` and replace `tree()`:

```php
    /**
     * The location tree with live listing counts (public). Cached with the
     * listings, because every listing that goes on or off the market moves a count.
     */
    public function tree(CatalogueCache $catalogue): JsonResponse
    {
        return response()->json($catalogue->remember(CatalogueCache::LISTINGS, 'tree', [], function (): array {
            $listingCounts = DB::table('market_activities')
                ->join('properties', 'market_activities.property_id', '=', 'properties.id')
                ->where('market_activities.status', MarketActivityStatus::ACTIVE->value)
                ->whereNull('market_activities.deleted_at')
                ->whereNull('properties.deleted_at')
                ->select('properties.location_id', DB::raw('COUNT(*) as count'))
                ->groupBy('properties.location_id')
                ->pluck('count', 'location_id');

            $locations = Location::query()
                ->orderBy('name')
                ->get();

            return ['data' => $this->buildTree($locations, null, $listingCounts)];
        }));
    }
```

Keep the existing docblock of `tree()` if it has one, and merge the two sentences above into it.

In `PropertyTypeController.php`, add the import and replace `index()`:

```php
    public function index(CatalogueCache $catalogue): JsonResponse
    {
        return response()->json($catalogue->remember(
            CatalogueCache::REFERENCE,
            'property-types',
            [],
            fn (): array => response()->json([
                'data' => PropertyTypeResource::collection(PropertyType::orderBy('name')->get()),
            ])->getData(true),
        ));
    }
```

In `AmenityController.php`, add the import and replace `index()`:

```php
    public function index(CatalogueCache $catalogue): JsonResponse
    {
        return response()->json($catalogue->remember(CatalogueCache::REFERENCE, 'amenities', [], function (): array {
            $categories = AmenityCategory::query()
                ->where('is_active', true)
                ->with(['amenities' => fn ($q) => $q->where('is_active', true)->orderBy('name')])
                ->orderBy('name')
                ->get();

            return response()->json(['data' => AmenityCategoryResource::collection($categories)])->getData(true);
        }));
    }
```

- [ ] **Step 7: Run the cache tests, then every listing test**

Run: `php artisan test --compact tests/Feature/Performance/CatalogueCacheTest.php`
Expected: all pass.

Run: `php artisan test --compact tests/Feature/Listing tests/Feature/Performance tests/Feature/Security`
Expected: all green. The existing shape tests prove the JSON round trip changed no response.

If a zero-query test fails on one leftover query, print `sqlDuring()` and identify it. A middleware query (for example a session or user lookup) is a real finding: report it, file an issue, and do not loosen the assertion.

- [ ] **Step 8: Prove the tests discriminate** (restore each change after watching it fail)

| Mutation | Test that must FAIL |
|---|---|
| In `index()`, call `$search()` directly instead of `remember()` | `serves a repeated feed… (feed)` |
| Remove `'country' => $countryId` from the `index()` key | `keeps each fenced country apart` |
| Return `$parts` unchanged from `canonical()` | `shares one entry between the spellings of one search` |
| Replace `Paginator::resolveCurrentPage()` with `$request->integer('page', 1)` | `shares one entry…` (`page=abc` and `page=0`) |
| Remove the `max_page` check | `caches the first five pages of a feed and no deeper` |
| Move the `ACTIVE` check inside the `remember()` closure | `answers 404 at once for a cached listing that leaves the market` |
| In `show()`, return `['data' => new MarketActivityResource($listing)]` without the round trip | `serves a repeated listing…` (an incomplete class comes back from Redis) |
| Add `'viewer' => $request->user()?->id,` to `MarketActivityResource::toArray()` | the `MarketActivityResource` case of the sweep |

- [ ] **Step 9: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add config/catalogue.php app/Services/Listing/CatalogueCache.php app/Providers/AppServiceProvider.php app/Http/Controllers/Api/V1/Listing .env.example tests/Feature/Performance/CatalogueCacheTest.php
git commit -m "perf(catalogue): cache the public reads on Redis under version keys

Feed (first 5 pages), map, single listings and the location tree for 60 s;
property types and amenities for an hour. Keys carry the canonical filters,
the page and the fenced country; values are plain arrays. A repeated request
runs no query on listings, properties or media.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task B5: Emptying the cache on every write

**Files:**
- Create: `app/Models/Concerns/BumpsCatalogueCache.php`
- Modify: `app/Models/MarketActivity.php`, `Property.php`, `Media.php`, `Location.php` (use the trait)
- Modify: `app/Models/PropertyType.php`, `Amenity.php`, `AmenityCategory.php` (use the trait and name their families)
- Modify: `app/Services/Admin/UserModerationService.php` (`__construct`, `archiveListings`)
- Modify: `app/Services/Listing/ListingTakedownService.php` (constructor, `returnLiveListingsToDraft`)
- Modify: `app/Console/Commands/SeedDemoContent.php` (`handle`)
- Test: `tests/Feature/Performance/CatalogueInvalidationTest.php`

**Interfaces:**
- Consumes: `CatalogueCache::bump()`, `version()` and `batch()` (Task B4).
- Produces: `catalogueCacheFamilies(): list<string>` on every trait-using model (default `[CatalogueCache::LISTINGS]`).

- [ ] **Step 1: Write the failing test**

Create `tests/Feature/Performance/CatalogueInvalidationTest.php`:

```php
<?php

declare(strict_types=1);

use App\Models\Amenity;
use App\Models\AmenityCategory;
use App\Models\Location;
use App\Models\MarketActivity;
use App\Models\Media;
use App\Models\Property;
use App\Models\PropertyType;
use App\Models\User;
use App\Services\Admin\UserModerationService;
use App\Services\Listing\CatalogueCache;
use App\Services\Listing\ListingService;
use App\Services\Listing\ListingTakedownService;
use App\Services\Listing\PropertyService;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

/*
 * Every write that changes what the public catalogue shows empties its cache
 * (Phase C1, spec §2). Model events cover Eloquent writes; the two bulk
 * statements that fire none bump by hand. A bump waits for its transaction.
 */

beforeEach(function (): void {
    $this->seed(RoleSeeder::class);
    Storage::fake('local');
    Storage::fake('public');
    Notification::fake();
    config(['media.min_photos_to_publish' => 0]);
});

/** Asserts that the write empties the family: its version moves. */
function expectToEmpty(string $family, Closure $write): void
{
    $catalogue = app(CatalogueCache::class);
    $before = $catalogue->version($family);

    $write();

    expect($catalogue->version($family))->toBeGreaterThan($before, "the write left the {$family} cache in place");
}

function catalogueAgent(): User
{
    return User::factory()->withRole('agent')->publishingEnabled()->create();
}

/** A live listing on a photo-less property the agent owns. */
function liveListingOf(User $agent): MarketActivity
{
    return MarketActivity::factory()->active()->create([
        'user_id' => $agent->id,
        'property_id' => Property::factory()->create(['owner_id' => $agent->id])->id,
    ]);
}

it('shows a newly published listing on the very next request', function (): void {
    $agent = catalogueAgent();
    $listing = MarketActivity::factory()->draft()->create([
        'user_id' => $agent->id,
        'property_id' => Property::factory()->create(['owner_id' => $agent->id])->id,
    ]);

    $this->getJson('/api/v1/listings')->assertJsonPath('meta.total', 0);

    app(ListingService::class)->publish($listing->fresh());

    expect($this->getJson('/api/v1/listings')->json('data.*.id'))->toBe([$listing->uuid]);
});

it('drops an archived listing from the very next feed', function (): void {
    $listing = liveListingOf(catalogueAgent());
    $this->getJson('/api/v1/listings')->assertJsonPath('meta.total', 1);

    app(ListingService::class)->archive($listing);

    $this->getJson('/api/v1/listings')->assertJsonPath('meta.total', 0);
});

it('empties the listings cache when a listing is updated', function (): void {
    $listing = liveListingOf(catalogueAgent());

    expectToEmpty(CatalogueCache::LISTINGS, fn () => app(ListingService::class)->update($listing, ['price' => 123456]));
});

it('empties the listings cache when a listing is concluded', function (): void {
    $listing = liveListingOf(catalogueAgent());

    expectToEmpty(CatalogueCache::LISTINGS, fn () => app(ListingService::class)->conclude($listing));
});

it('empties the listings cache when a listing is deleted', function (): void {
    $listing = liveListingOf(catalogueAgent());

    expectToEmpty(CatalogueCache::LISTINGS, fn () => app(ListingService::class)->delete($listing));
});

it('empties the listings cache when a deleted listing is restored', function (): void {
    $listing = liveListingOf(catalogueAgent());
    $listing->deleteQuietly();

    expectToEmpty(CatalogueCache::LISTINGS, fn () => $listing->restore());
});

it('empties the listings cache when only a property\'s amenities change', function (): void {
    $property = Property::factory()->create();
    $amenity = Amenity::factory()->create();

    expectToEmpty(CatalogueCache::LISTINGS, fn () => app(PropertyService::class)->update($property, ['amenity_ids' => [$amenity->uuid]]));
});

it('empties the listings cache when a photo is added, concealed or removed', function (): void {
    $property = Property::factory()->create();

    expectToEmpty(CatalogueCache::LISTINGS, fn () => Media::factory()->create(['mediable_type' => Property::class, 'mediable_id' => $property->id]));

    $media = Media::query()->firstOrFail();

    expectToEmpty(CatalogueCache::LISTINGS, fn () => $media->forceFill(['concealed_at' => now()])->save());
    expectToEmpty(CatalogueCache::LISTINGS, fn () => $media->delete());
});

it('empties the listings cache when a location is renamed', function (): void {
    $location = Location::factory()->create();

    expectToEmpty(CatalogueCache::LISTINGS, fn () => $location->forceFill(['name' => 'Bonapriso Nord'])->save());
});

it('empties both families when a property type is renamed, whose name every listing carries', function (): void {
    $type = PropertyType::factory()->create();

    expectToEmpty(CatalogueCache::REFERENCE, fn () => $type->forceFill(['name' => 'Duplex'])->save());
    expectToEmpty(CatalogueCache::LISTINGS, fn () => $type->forceFill(['name' => 'Triplex'])->save());
});

it('shows a renamed property type on the very next request', function (): void {
    $type = PropertyType::factory()->create(['name' => 'Duplex']);
    $this->getJson('/api/v1/property-types')->assertJsonPath('data.0.name', 'Duplex');

    $type->forceFill(['name' => 'Triplex'])->save();

    $this->getJson('/api/v1/property-types')->assertJsonPath('data.0.name', 'Triplex');
});

it('empties the reference cache when an amenity or a category is switched off', function (): void {
    $amenity = Amenity::factory()->create();
    $category = AmenityCategory::factory()->create();

    expectToEmpty(CatalogueCache::REFERENCE, fn () => $amenity->forceFill(['is_active' => false])->save());
    expectToEmpty(CatalogueCache::REFERENCE, fn () => $category->forceFill(['is_active' => false])->save());
});

it('empties the listings cache when an agent is suspended, although the archive is one bulk statement', function (): void {
    // The listing has no photos. Concealing one would save a Media row and
    // bump on its own, and the test would pass without the bump it guards.
    $agent = catalogueAgent();
    liveListingOf($agent);
    $admin = User::factory()->withRole('admin')->create();

    expectToEmpty(CatalogueCache::LISTINGS, fn () => app(UserModerationService::class)->suspend($agent, $admin, 'Phase C1 test'));
});

it('empties the listings cache when live listings go back to draft through one raw UPDATE', function (): void {
    $agent = catalogueAgent();
    liveListingOf($agent);

    expectToEmpty(CatalogueCache::LISTINGS, fn () => app(ListingTakedownService::class)->returnLiveListingsToDraft($agent));
});

it('holds a bump back until its transaction commits', function (): void {
    $listing = liveListingOf(catalogueAgent());
    $catalogue = app(CatalogueCache::class);
    $before = $catalogue->version(CatalogueCache::LISTINGS);

    DB::transaction(function () use ($listing, $catalogue, $before): void {
        $listing->update(['price' => 99999]);

        expect($catalogue->version(CatalogueCache::LISTINGS))->toBe($before);
    });

    expect($catalogue->version(CatalogueCache::LISTINGS))->toBeGreaterThan($before);
});

it('leaves the cache in place when the write is rolled back', function (): void {
    $listing = liveListingOf(catalogueAgent());
    $catalogue = app(CatalogueCache::class);
    $before = $catalogue->version(CatalogueCache::LISTINGS);

    try {
        DB::transaction(function () use ($listing): void {
            $listing->update(['price' => 99999]);

            throw new RuntimeException('roll back');
        });
    } catch (RuntimeException) {
        // expected
    }

    expect($catalogue->version(CatalogueCache::LISTINGS))->toBe($before);
});

it('bumps each family once for a whole batch of writes', function (): void {
    $catalogue = app(CatalogueCache::class);
    $before = $catalogue->version(CatalogueCache::LISTINGS);

    $catalogue->batch(fn () => MarketActivity::factory()->active()->count(3)->create());

    expect($catalogue->version(CatalogueCache::LISTINGS))->toBe($before + 1);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `php artisan test --compact tests/Feature/Performance/CatalogueInvalidationTest.php`
Expected: FAIL. Nothing bumps yet, so the versions never move and the published listing stays invisible. `leaves the cache in place…` passes already.

- [ ] **Step 3: Write the trait**

Create `app/Models/Concerns/BumpsCatalogueCache.php`:

```php
<?php

declare(strict_types=1);

namespace App\Models\Concerns;

use App\Services\Listing\CatalogueCache;
use Illuminate\Database\Eloquent\Model;

/**
 * Empties the public catalogue cache whenever the model is written (Phase C1).
 *
 * `saved` covers creates, updates, `forceFill()->save()`, a soft-delete
 * `restore()`, and even a `save()` with nothing dirty: Eloquent fires `saved`
 * for a clean model too. That is why PropertyService's amenity `sync()` needs
 * no bump of its own. `deleted` covers deletes, soft or not.
 *
 * Bulk query-builder statements fire no events, which is why the two bulk
 * paths, the suspension archive and the take-down to draft, bump explicitly.
 *
 * @mixin Model
 */
trait BumpsCatalogueCache
{
    public static function bootBumpsCatalogueCache(): void
    {
        $bump = static function (Model $model): void {
            $catalogue = app(CatalogueCache::class);

            foreach ($model->catalogueCacheFamilies() as $family) {
                $catalogue->bump($family);
            }
        };

        static::saved($bump);
        static::deleted($bump);
    }

    /**
     * The cache families this model's rows appear in.
     *
     * @return list<string>
     */
    public function catalogueCacheFamilies(): array
    {
        return [CatalogueCache::LISTINGS];
    }
}
```

- [ ] **Step 4: Use it on the seven models**

On `MarketActivity`, `Property`, `Media` and `Location`, add `use BumpsCatalogueCache;` to the class's trait list and `use App\Models\Concerns\BumpsCatalogueCache;` to the imports.

On `PropertyType` and `Amenity`, add the trait and this method:

```php
    /**
     * Reference data, whose name also appears inside every listing payload.
     *
     * @return list<string>
     */
    public function catalogueCacheFamilies(): array
    {
        return [CatalogueCache::REFERENCE, CatalogueCache::LISTINGS];
    }
```

On `AmenityCategory`, add the trait and:

```php
    /**
     * Categories appear only in the amenity list.
     *
     * @return list<string>
     */
    public function catalogueCacheFamilies(): array
    {
        return [CatalogueCache::REFERENCE];
    }
```

Add `use App\Services\Listing\CatalogueCache;` to those three files.

- [ ] **Step 5: Bump by hand after the two bulk statements**

In `UserModerationService.php`, add the import `use App\Services\Listing\CatalogueCache;` and extend the constructor:

```php
    public function __construct(
        private AuditService $audit,
        private MediaVisibilityService $mediaVisibility,
        private CatalogueCache $catalogue,
    ) {}
```

In `archiveListings()`, replace the block from the comment `The photos have to come down with the listings (#113)` through its `if`:

```php
        /*
         * A bulk UPDATE fires no model events, which is why both follow-ups are
         * explicit calls rather than observers. The photos have to come down
         * with the listings (#113), or the platform is still serving the images
         * of an account it has just banned. And the catalogue cache must be
         * emptied, or the listings stay in search results until it expires
         * (Phase C1).
         */
        if ($archived > 0) {
            $this->catalogue->bump(CatalogueCache::LISTINGS);
            $this->mediaVisibility->syncForAgent($target->id);
        }
```

In `ListingTakedownService.php`, add the import, a constructor, and the bump:

```php
    public function __construct(private CatalogueCache $catalogue) {}
```

Replace the `return array_map(...)` line of `returnLiveListingsToDraft()` with:

```php
        $uuids = array_map(static fn (object $row): string => $row->uuid, $rows);

        // A raw UPDATE fires no model events: empty the catalogue cache by hand (Phase C1).
        if ($uuids !== []) {
            $this->catalogue->bump(CatalogueCache::LISTINGS);
        }

        return $uuids;
```

- [ ] **Step 6: Seed the demo catalogue inside one batch**

In `app/Console/Commands/SeedDemoContent.php`:
- add the import;
- change the signature to `public function handle(DemoContentSeeder $seeder, CatalogueCache $catalogue): int`;
- replace `$seeder->run();` with:

```php
        // One cache bump for the whole catalogue, not one per row (Phase C1).
        $catalogue->batch(fn () => $seeder->run());
```

- [ ] **Step 7: Run the invalidation tests, then the whole suite**

Run: `php artisan test --compact tests/Feature/Performance/CatalogueInvalidationTest.php`
Expected: all pass.

Run: `php artisan test --compact`
Expected: all green.

- [ ] **Step 8: Prove the tests discriminate** (restore each change after watching it fail)

| Mutation | Test that must FAIL |
|---|---|
| Remove the trait from `MarketActivity` | `shows a newly published listing…`, `drops an archived listing…`, `…updated`, `…concluded`, `…deleted`, `…restored` |
| Remove the trait from `Property` | `…only a property's amenities change` |
| Remove the trait from `Media` | `…a photo is added, concealed or removed` |
| Remove the trait from `Location` | `…a location is renamed` |
| Return `[CatalogueCache::REFERENCE]` from `PropertyType` | `empties both families when a property type is renamed…` |
| Remove the explicit bump in `archiveListings()` | `…an agent is suspended…` |
| Remove the explicit bump in `returnLiveListingsToDraft()` | `…back to draft through one raw UPDATE` |
| In `bump()`, run the increment directly instead of inside `DB::afterCommit()` | `holds a bump back until its transaction commits` and `leaves the cache in place…` |
| Make `batch()` just `return $work();` | `bumps each family once for a whole batch of writes` |

- [ ] **Step 9: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Models app/Services/Admin/UserModerationService.php app/Services/Listing/ListingTakedownService.php app/Console/Commands/SeedDemoContent.php tests/Feature/Performance/CatalogueInvalidationTest.php
git commit -m "perf(catalogue): empty the cache on every write, after commit

Model events on listings, properties, media, locations, property types,
amenities and categories; explicit bumps after the suspension archive and
the take-down to draft, which are bulk statements. The demo seed bumps once.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task B6: Changelogs, then the first backend PR

**Files:**
- Modify: `plan/changelog/devLog.md` (new entry on top)
- Modify: `plan/changelog/prodLog.md` (new entry on top)

- [ ] **Step 1: Run the whole gate**

Run: `vendor/bin/pint --format agent && php artisan test --compact`
Expected: Pint clean, every test green. Note the suite's test and assertion counts for the devLog.

- [ ] **Step 2: Write the devLog entry**

Insert after the `---` that follows the file's introduction:

```markdown
## [2026-10-16] Phase C1, visitor and cache

**Scope:** `feat/c1-visitor-cache`. New `config/trustedproxy.php`, `config/throttle.php`, `config/catalogue.php`; `AppServiceProvider` limiters; `routes/api.php`; new `CatalogueCache` and `BumpsCatalogueCache`; the four public listing controllers; `UserModerationService`, `ListingTakedownService`, `SeedDemoContent`. Suite **<before> → <after>**, all green. Spec: `drim-home-fo/docs/superpowers/specs/2026-10-16-client-app-phase-c1-live-data-design.md`. Plan: `drim-home-fo/docs/superpowers/plans/2026-10-16-client-app-phase-c1-live-data.md`.

### Why

The client app moves from captured fixtures to this API, through its Nuxt server. Laravel saw that server, not the visitor, and the public read routes had no throttle at all. The catalogue will be large, so the user asked for caching now rather than after launch.

### What

- **Proxy trust.** `X-Forwarded-For` is believed only from `TRUSTED_PROXIES`, never `*`. The API stays publicly reachable for webhooks and the admin app.
- **Rate limits by device.**
  - A LAN or a carrier-grade NAT puts many people behind one IP. Guests are therefore limited per device, using the `X-Device-Id` the Nuxt server sends, believed only from a trusted proxy and only as a UUID.
  - Every request also counts against a 1,000/min per-IP ceiling, which stops clients that drop cookies.
  - A new `public` limiter (120/min) covers every public read; `api` stays at 60/min.
  - The `X-RateLimit-*` headers describe whichever budget is closer to running out: Laravel keeps the headers of the limit with the fewest attempts left.
- **Redis** is the cache and rate-limiter store, through phpredis. Tests use Redis databases 14 and 15.
- **The catalogue cache.**
  - The feed (first five pages), the map, single listings and the tree are cached for 60 s; property types and amenities for an hour.
  - Keys carry the canonical filters, the page and the fenced country. Values are JSON-ready arrays.
  - Version keys, bumped after commit by model events and by the two bulk paths, empty a family in one increment.
  - The listing route binding still runs on a hit, so a listing that leaves the market answers 404 at once.

### Tests

`TrustedProxyTest`, `VisitorRateLimitTest`, `RedisCacheStoreTest`, `CatalogueCacheTest` (query counts on Redis: a hit reads no listing, property or media table), `CatalogueInvalidationTest` (every write path). Each was proven by breaking the production line it protects.

---
```

Replace `<before>` and `<after>` with the counts from `main` (run the suite there, or take them from the previous entry) and from Step 1.

- [ ] **Step 3: Write the prodLog entry**

Insert at the same place in `prodLog.md`:

```markdown
## [2026-10-16] Phase C1, visitor and cache

### TL;DR

**No migration. New PHP extension, new env vars, Redis required.** Public read routes are now rate limited.

### Pre-deployment checklist

1. Install Redis 8 and `php8.4-redis` on the server. Without the extension the app cannot boot with `CACHE_STORE=redis`.
2. Set:
   - `CACHE_STORE=redis` and the `REDIS_*` connection variables.
   - `TRUSTED_PROXIES`: the Nuxt server's address and any reverse proxy in front of Laravel, comma-separated. **Never `*`.**
   - `API_RATE_LIMIT_PER_MINUTE=60`, `PUBLIC_RATE_LIMIT_PER_MINUTE=120`, `API_RATE_LIMIT_PER_IP_PER_MINUTE=1000` and `SENSITIVE_RATE_LIMIT_PER_MINUTE=5`. These are the defaults; tune the ceiling from real traffic.
   - `CATALOGUE_CACHE_TTL=60` and `CATALOGUE_REFERENCE_CACHE_TTL=3600` (the defaults).
3. Before going live, resolve drim-home#201: the rate limiter must not share an evicting Redis instance with the cache.
4. `php artisan config:cache`, then restart PHP-FPM and the queue workers.

### API changes

- Every public `GET` (reference data, plans, listings, map, agents, reviews, trust scores) carries `X-RateLimit-*` headers and can answer 429.
- Public catalogue responses may be up to 60 s old, for agent name, avatar and trust score only. Every listing write shows on the next request.

---
```

- [ ] **Step 4: Commit, push and open the PR**

```bash
git add plan/changelog/devLog.md plan/changelog/prodLog.md
git commit -m "docs(changelog): Phase C1, visitor and cache

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -u origin feat/c1-visitor-cache
gh pr create --base main --title "Phase C1: visitor identity, device-aware throttling, Redis catalogue cache" --body "$(cat <<'EOF'
## Summary
- Forwarded headers are trusted only from `TRUSTED_PROXIES`.
- Guests are limited per device (`X-Device-Id` from the Nuxt server) under a 1,000/min per-IP ceiling. A new `public` limiter (120/min) covers every public read, which had no throttle.
- Redis (phpredis) is the cache and rate-limiter store.
- The public catalogue is cached under version keys. They are bumped after commit by model events and by the two bulk paths.

Spec: `drim-home-fo/docs/superpowers/specs/2026-10-16-client-app-phase-c1-live-data-design.md` §1–§2. Deploy steps in `plan/changelog/prodLog.md`. Follow-up for deployment: #201.

## Test plan
- [ ] CI green, with the new redis service
- [ ] `CatalogueCacheTest`: a cache hit runs no query on listings, properties or media
- [ ] `CatalogueInvalidationTest`: every write path empties the cache
- [ ] `VisitorRateLimitTest`: per-device budgets, per-IP ceiling, per-user limits, spoofing ignored

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

Report the PR link and wait for CI. **Do not merge:** merging is the user's call. If CI is red, fix the cause on the branch and push again.

---

# Part 2: backend PR "demo photos" (`drim-home`)

**Branch:** from the up-to-date `main` once PR 1 is merged, or from `feat/c1-visitor-cache` if the user wants the two PRs stacked. Ask which. `git switch -c feat/c1-demo-photos`.

### Task B7: `media.pool_key` and its guards

**Files:**
- Create: `database/migrations/<timestamp>_add_pool_key_to_media_table.php`, through `php artisan make:migration add_pool_key_to_media_table --table=media --no-interaction`
- Modify: `app/Models/Media.php` (`isPooled()`)
- Modify: `app/Services/Media/MediaPipeline.php` (`poolVariantPath()`, `variantPath()`)
- Modify: `app/Services/Media/MediaVisibilityService.php` (`conceal()`)
- Modify: `app/Console/Commands/VerifyProductionSafety.php` (check 8, `pooledMediaCount()`)
- Test: `tests/Feature/Media/DemoPhotoPoolTest.php` and `tests/Feature/Security/DemoMediaSafetyTest.php`

**Interfaces:**
- Produces, for Tasks B9 and C3:
  - `Media::isPooled(): bool`;
  - `MediaPipeline::poolVariantPath(string $poolKey, int $width, string $format): string`, which returns `demo/{key}/{w}.{fmt}`;
  - `MediaPipeline::variantPath()` resolves to the pool for a pooled row;
  - the column `media.pool_key varchar(64) null`, which is not fillable and is set by factories and seeders only.

- [ ] **Step 1: Write the failing tests**

Create `tests/Feature/Media/DemoPhotoPoolTest.php`:

```php
<?php

declare(strict_types=1);

use App\Models\Media;
use App\Models\Property;
use App\Services\Listing\MediaService;
use App\Services\Media\MediaPipeline;
use App\Services\Media\MediaVisibilityService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;

uses(RefreshDatabase::class);

/*
 * Demo media rows share one set of stock-photo files through `pool_key`
 * (Phase C1, spec §4): about 37,500 rows, 80 photos. Shared files must never
 * be moved or deleted through one row. Concealing or deleting a pooled row
 * changes the row, never the pool.
 */

beforeEach(function (): void {
    Storage::fake('local');
    Storage::fake('public');
});

/** A processed demo photo pointing at pool photo `kitchen-01`, whose six files exist. */
function pooledKitchenPhoto(): Media
{
    $media = Media::factory()->create([
        'mediable_type' => Property::class,
        'mediable_id' => Property::factory()->create()->id,
        'pool_key' => 'kitchen-01',
        'processed_at' => now(),
        'width' => 1600,
        'height' => 1067,
    ]);

    foreach (config('media.widths') as $width) {
        foreach (config('media.formats') as $format) {
            Storage::disk('public')->put(MediaPipeline::poolVariantPath('kitchen-01', (int) $width, (string) $format), 'shared bytes');
        }
    }

    return $media;
}

/** @return list<string> */
function kitchenPoolFiles(): array
{
    return Storage::disk('public')->allFiles('demo/kitchen-01');
}

it('serves a pooled row from the pool, and every other row from its own files', function (): void {
    $pooled = pooledKitchenPhoto();
    $own = Media::factory()->create(['processed_at' => now(), 'width' => 1600, 'height' => 1200]);

    expect($pooled->isPooled())->toBeTrue()
        ->and($own->isPooled())->toBeFalse()
        ->and(MediaPipeline::variantPath($pooled, 800, 'webp'))->toBe('demo/kitchen-01/800.webp')
        ->and(MediaPipeline::variantPath($own, 800, 'webp'))->toBe("m/{$own->uuid}/800.webp")
        ->and($pooled->variantUrls()['800.webp'])->toEndWith('/storage/demo/kitchen-01/800.webp');
});

it('conceals a pooled row by its flag alone, leaving the shared files in place', function (): void {
    $media = pooledKitchenPhoto();

    // No live listing on the property, so its photos must be hidden.
    app(MediaVisibilityService::class)->syncForProperty($media->mediable);

    expect($media->fresh()->concealed_at)->not->toBeNull()
        ->and($media->fresh()->variantUrls())->toBe([])
        ->and(kitchenPoolFiles())->toHaveCount(6)
        ->and(Storage::disk('local')->allFiles('concealed'))->toBe([]);
});

/*
 * Passes before this task too: MediaService::delete() removes only the upload
 * path today. It is the guard the fix for #202 (delete the derivatives of a
 * deleted photo) must keep green, or deleting one demo photo would delete the
 * pool under thousands of rows.
 */
it('never deletes the pool through one deleted row', function (): void {
    $media = pooledKitchenPhoto();

    app(MediaService::class)->delete($media);

    expect(Media::query()->whereKey($media->id)->exists())->toBeFalse()
        ->and(kitchenPoolFiles())->toHaveCount(6);
});
```

Create `tests/Feature/Security/DemoMediaSafetyTest.php`:

```php
<?php

declare(strict_types=1);

use App\Models\Media;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/*
 * Demo media share stock-photo files through `pool_key` (Phase C1). They must
 * never reach a real database unnoticed, so the deploy guard fails on any
 * row that carries one. The command exits non-zero in this suite whatever
 * happens (Scramble is installed), so each test pins its own line.
 */

it('fails when demo media rows sharing the photo pool are present', function (): void {
    Media::factory()->create(['pool_key' => 'kitchen-01']);

    $this->artisan('app:verify-production-safety')
        ->expectsOutputToContain('[FAIL] Demo media present: 1 media rows')
        ->assertFailed();
});

it('passes the demo media check when no row carries a pool_key', function (): void {
    Media::factory()->create();

    $this->artisan('app:verify-production-safety')
        ->expectsOutputToContain('[PASS] No demo media rows.');
});
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `php artisan test --compact tests/Feature/Media/DemoPhotoPoolTest.php tests/Feature/Security/DemoMediaSafetyTest.php`
Expected: FAIL. The column `pool_key` does not exist.

- [ ] **Step 3: The migration**

Run: `php artisan make:migration add_pool_key_to_media_table --table=media --no-interaction`, then make the generated file:

```php
<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Demo data only (Phase C1): rows that share one set of stock-photo files
     * under demo/{pool_key}/ instead of owning their own derivatives. About
     * 37,500 demo rows point at 80 photos; real files per row would mean
     * roughly 225,000 files.
     *
     * Never set in production: `app:verify-production-safety` fails if any row
     * carries one. No index, because nothing queries by it. A nullable column
     * without a default is a metadata-only change on PostgreSQL, so it takes
     * no table rewrite and no long lock.
     */
    public function up(): void
    {
        Schema::table('media', function (Blueprint $table): void {
            $table->string('pool_key', 64)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('media', function (Blueprint $table): void {
            $table->dropColumn('pool_key');
        });
    }
};
```

Run: `php artisan migrate`
Expected: one migration ran.

- [ ] **Step 4: `isPooled()`, and the pool's paths**

In `app/Models/Media.php`, after `isProcessed()`, add:

```php
    /**
     * Whether this row shares the demo photo pool's files instead of owning
     * its own derivatives (Phase C1). Shared files must never be moved or
     * deleted through one row.
     */
    public function isPooled(): bool
    {
        return $this->pool_key !== null;
    }
```

`pool_key` stays out of `$fillable`. Factories set it (they create unguarded), and nothing in the app does.

In `app/Services/Media/MediaPipeline.php`, replace `variantPath()` with:

```php
    /**
     * The public URL of one variant. Convention, not lookup.
     *
     * A pooled demo row points at the shared pool's files (`demo:photos`); every
     * other row at its own.
     */
    public static function variantPath(Media $media, int $width, string $format): string
    {
        return $media->isPooled()
            ? self::poolVariantPath((string) $media->pool_key, $width, $format)
            : "m/{$media->uuid}/{$width}.{$format}";
    }

    /**
     * Where one variant of a demo pool photo lives (Phase C1).
     */
    public static function poolVariantPath(string $poolKey, int $width, string $format): string
    {
        return "demo/{$poolKey}/{$width}.{$format}";
    }
```

- [ ] **Step 5: Conceal a pooled row without touching the pool**

In `app/Services/Media/MediaVisibilityService.php`, replace `conceal()`:

```php
    /**
     * Move derivatives off the public disk.
     *
     * Moved, not deleted: restoring a wrongly-suspected agent then costs a file
     * move rather than re-encoding their entire catalogue — which is the same
     * reasoning that makes {@see AgentPublishingService::restore()}
     * cheap enough to actually use.
     *
     * A pooled demo row shares its files with thousands of others, so hiding it
     * is the flag alone (Phase C1). `reveal()` needs no such guard: it only
     * restores files that a conceal parked, and a pooled conceal parks none.
     */
    private function conceal(Media $media): void
    {
        if (! $media->isPooled()) {
            $public = Storage::disk(config('media.disks.derivatives'));
            $private = Storage::disk(config('media.disks.originals'));

            foreach ($this->variantPaths($media) as $path) {
                if (! $public->exists($path)) {
                    continue;
                }

                $private->put(self::CONCEALED_PREFIX.$path, $public->get($path));
                $public->delete($path);
            }
        }

        $media->forceFill(['concealed_at' => now()])->save();
    }
```

- [ ] **Step 6: Check 8 of the production safety command**

In `app/Console/Commands/VerifyProductionSafety.php`, in `handle()`, after the block for check 7 (invalid indexes) and before `if ($failed) {`, add:

```php
        // Check 8: no demo media, whose rows share stock-photo files (Phase C1)
        $pooledMedia = $this->pooledMediaCount();

        if ($pooledMedia === null) {
            $this->warn('[WARN] Could not check for demo media — the database was not reachable.');
        } elseif ($pooledMedia > 0) {
            $this->error("[FAIL] Demo media present: {$pooledMedia} media rows share the demo photo pool (pool_key). Demo data has reached this database; remove it before deploying.");
            $failed = true;
        } else {
            $this->info('[PASS] No demo media rows.');
        }
```

Add, after `invalidIndexes()`:

```php
    /**
     * Media rows pointing at the demo photo pool, or null when the database is
     * not reachable.
     */
    private function pooledMediaCount(): ?int
    {
        try {
            return DB::table('media')->whereNotNull('pool_key')->count();
        } catch (Throwable) {
            return null;
        }
    }
```

`DB` and `Throwable` are already imported (check 7 uses both).

- [ ] **Step 7: Run the tests**

Run: `php artisan test --compact tests/Feature/Media tests/Feature/Security`
Expected: all green, including the existing `MediaTakedownTest` and `ProductionSafetyTest`.

- [ ] **Step 8: Prove the tests discriminate** (restore each change after watching it fail)

| Mutation | Test that must FAIL |
|---|---|
| `variantPath()` always returns `m/{uuid}/…` | `serves a pooled row from the pool…` |
| Remove `if (! $media->isPooled())` in `conceal()` | `conceals a pooled row by its flag alone…` (the pool loses its files) |
| In `MediaService::delete()`, delete every `variantPath()` of the ladder on the public disk | `never deletes the pool through one deleted row` |
| Return `0` from `pooledMediaCount()` | `fails when demo media rows sharing the photo pool are present` |

- [ ] **Step 9: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add database/migrations app/Models/Media.php app/Services/Media/MediaPipeline.php app/Services/Media/MediaVisibilityService.php app/Console/Commands/VerifyProductionSafety.php tests/Feature/Media/DemoPhotoPoolTest.php tests/Feature/Security/DemoMediaSafetyTest.php
git commit -m "feat(media): pool_key lets demo rows share stock-photo files, guarded both ways

A pooled row's variants resolve to demo/{key}/. Concealing one flips the flag
and never moves the shared files; the deploy guard fails on any pooled row.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task B8: The demo photo set (Openverse), approved by the user

**Source (the user's decision, 2026-10-16):** Pexels has paused new API keys, so the photos come from **Openverse** (`api.openverse.org`), WordPress's open catalogue of Flickr and Wikimedia Commons images.
- It needs no key; anonymous calls are rate limited, so the scripts pace themselves.
- Only licences that allow both commercial use and modification are kept: CC0, the Public Domain Mark, CC BY and CC BY-SA (`license_type=commercial,modification`).
- CC BY and CC BY-SA require attribution and a note of changes. `CREDITS.md` gives both for every photo, and a test enforces it.

⚠️ **One checkpoint belongs to the user:** approving the contact sheet before anything is committed (spec §4). How the photos look is the user's call.

**Files:**
- Create: `database/seeders/demo-photos/*.jpg` (82 photos, longest side ≤ 1600 px, ≤ about 170 KB each)
- Create: `database/seeders/demo-photos/manifest.json` and `database/seeders/demo-photos/CREDITS.md`
- Test: `tests/Feature/Media/DemoPhotoCreditsTest.php`
- Throwaway, not committed: `openverse-candidates.php` and `openverse-build-pool.php` in the scratchpad (`C:\Users\jtuku\AppData\Local\Temp\claude\D--laragon-www-drim-home\7e7a3585-3b0e-4ae9-bc10-49a184e38247\scratchpad\`).

**Interfaces:**
- Produces, for Task B9: `manifest.json`, an object keyed by pool key (`kitchen-03`), each value shaped `{category, width, height, openverse_id, title, source, photographer, photographer_url, licence, licence_url}`.
- Categories and how many photos each keeps:

| Category | Photos |
|---|---|
| `exterior-apartment` | 8 |
| `exterior-house` | 8 |
| `exterior-small` | 5 |
| `land` | 8 |
| `commercial` | 8 |
| `industrial` | 6 |
| `living` | 8 |
| `bedroom` | 8 |
| `kitchen` | 6 |
| `bathroom` | 6 |
| `balcony` | 4 |
| `hallway` | 4 |
| `view` | 3 |

- [ ] **Step 1: Write the candidate script**

Write `openverse-candidates.php` in the scratchpad:

```php
<?php

// Phase C1 curation helper, throwaway (not committed).
// Usage: php openverse-candidates.php <out-dir>
// Writes <out-dir>/candidates.json and <out-dir>/contact-sheet.html.
// Openverse needs no key. Anonymous calls are rate limited, so the script waits between them.

declare(strict_types=1);

$out = $argv[1] ?? '';
if ($out === '' || ! is_dir($out)) {
    fwrite(STDERR, "usage: php openverse-candidates.php <existing out-dir>\n");
    exit(1);
}

const USER_AGENT = 'DrymHome demo-catalogue curation (dev only; contact: repository owner)';

/** category => [photos kept, search queries, aspect ratio]. About three candidates per photo kept are fetched. */
$categories = [
    'exterior-apartment' => [8, ['apartment building Douala', 'apartment building Africa', 'residential building tropical'], 'wide'],
    'exterior-house' => [8, ['house Cameroon', 'villa Africa', 'house tropical garden'], 'wide'],
    'exterior-small' => [5, ['small house Africa', 'modest house street Africa'], 'wide'],
    'land' => [8, ['empty plot land Africa', 'vacant lot', 'land for sale'], 'wide'],
    'commercial' => [8, ['shop front Africa', 'office building Douala', 'storefront street'], 'wide'],
    'industrial' => [6, ['warehouse exterior', 'industrial building Africa'], 'wide'],
    'living' => [8, ['living room interior', 'apartment living room'], 'wide'],
    'bedroom' => [8, ['bedroom interior', 'simple bedroom'], 'tall'],
    'kitchen' => [6, ['kitchen interior', 'small kitchen'], 'wide'],
    'bathroom' => [6, ['bathroom interior', 'small bathroom'], 'tall'],
    'balcony' => [4, ['apartment balcony', 'balcony'], 'wide'],
    'hallway' => [4, ['hallway interior', 'house entrance'], 'tall'],
    'view' => [3, ['Douala city view', 'city view from window'], 'wide'],
];

/** @return list<array<string, mixed>> */
function search(string $query, string $aspect, int $pageSize): array
{
    $curl = curl_init('https://api.openverse.org/v1/images/?'.http_build_query([
        'q' => $query,
        'license_type' => 'commercial,modification',
        'category' => 'photograph',
        'aspect_ratio' => $aspect,
        'size' => 'large',
        'page_size' => $pageSize,
    ]));
    curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 30, CURLOPT_USERAGENT => USER_AGENT]);
    $body = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    sleep(4); // stay well under the anonymous rate limit
    if ($status !== 200 || ! is_string($body)) {
        throw new RuntimeException("Openverse answered {$status} for '{$query}'.");
    }

    return json_decode($body, true, flags: JSON_THROW_ON_ERROR)['results'];
}

$candidates = [];
foreach ($categories as $category => [$keep, $queries, $aspect]) {
    $seen = [];
    $perQuery = (int) min(20, ceil($keep * 3 / count($queries)));
    foreach ($queries as $query) {
        foreach (search($query, $aspect, $perQuery) as $photo) {
            $attributionRequired = in_array($photo['license'], ['by', 'by-sa'], true);
            if (isset($seen[$photo['id']]) || ($attributionRequired && trim((string) $photo['creator']) === '')) {
                continue;
            }
            $seen[$photo['id']] = true;
            $id = sprintf('%s-c%02d', $category, count($seen));
            $candidates[$id] = ['category' => $category, 'photo' => $photo];
        }
    }
}

file_put_contents("{$out}/candidates.json", json_encode($candidates, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));

$sections = '';
foreach ($categories as $category => [$keep]) {
    $tiles = '';
    foreach ($candidates as $id => $candidate) {
        if ($candidate['category'] !== $category) {
            continue;
        }
        $photo = $candidate['photo'];
        $tiles .= sprintf(
            '<figure><a href="%s"><img src="%s" alt="%s" loading="lazy"></a><figcaption><b>%s</b> · %s · %s</figcaption></figure>',
            htmlspecialchars((string) $photo['foreign_landing_url']), htmlspecialchars((string) $photo['thumbnail']),
            htmlspecialchars((string) $photo['title']), $id, strtoupper((string) $photo['license']),
            htmlspecialchars((string) ($photo['creator'] ?: 'unknown')),
        );
    }
    $sections .= "<h2>{$category} <small>(keep {$keep})</small></h2><div class=\"grid\">{$tiles}</div>";
}
file_put_contents("{$out}/contact-sheet.html", '<!doctype html><meta charset="utf-8"><title>DrymHome demo photos</title>'
    .'<style>body{font:14px system-ui;margin:24px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}'
    .'img{width:100%;height:160px;object-fit:cover;border-radius:6px;background:#eee}figure{margin:0}figcaption{font-size:12px}</style>'
    .'<h1>Demo photo candidates</h1><p>Reply with the ids to drop: renders, faces, anything that does not look like Douala. The first remaining ones in each category are kept.</p>'.$sections);

echo count($candidates)." candidates written to {$out}\n";
```

- [ ] **Step 2: Run it, and send the user the contact sheet**

```bash
sp="/c/Users/jtuku/AppData/Local/Temp/claude/D--laragon-www-drim-home/7e7a3585-3b0e-4ae9-bc10-49a184e38247/scratchpad"
mkdir -p "$sp/openverse" && php "$sp/openverse-candidates.php" "$sp/openverse"
```

Expected: about 240 candidates, and about two minutes of waiting for the rate limit. Give the user the full path `C:\Users\jtuku\AppData\Local\Temp\claude\D--laragon-www-drim-home\7e7a3585-3b0e-4ae9-bc10-49a184e38247\scratchpad\openverse\contact-sheet.html` to open in their browser.

**Stop and wait** for the user's reply: the ids to drop, or "all good". If a category runs short after the drops, rerun the script for that category with other queries the user suggests.

- [ ] **Step 3: Write the build script**

Write `openverse-build-pool.php` in the scratchpad:

```php
<?php

// Phase C1 curation helper, throwaway (not committed).
// Usage: php openverse-build-pool.php <candidates.json> <dropped-ids, comma-separated or "-"> <repo>/database/seeders/demo-photos
// Keeps the first N approved candidates per category that download cleanly, then writes {key}.jpg
// (longest side ≤ 1600 px, ≤ ~170 KB), manifest.json and CREDITS.md.

declare(strict_types=1);

[$script, $candidatesFile, $droppedList, $target] = $argv + [null, '', '-', ''];
if (! is_file($candidatesFile) || ! is_dir($target)) {
    fwrite(STDERR, "usage: php openverse-build-pool.php <candidates.json> <dropped-ids|-> <target-dir>\n");
    exit(1);
}

const USER_AGENT = 'DrymHome demo-catalogue curation (dev only; contact: repository owner)';

$keep = [
    'exterior-apartment' => 8, 'exterior-house' => 8, 'exterior-small' => 5, 'land' => 8, 'commercial' => 8,
    'industrial' => 6, 'living' => 8, 'bedroom' => 8, 'kitchen' => 6, 'bathroom' => 6, 'balcony' => 4,
    'hallway' => 4, 'view' => 3,
];
$dropped = $droppedList === '-' ? [] : array_map('trim', explode(',', $droppedList));
$candidates = json_decode((string) file_get_contents($candidatesFile), true, flags: JSON_THROW_ON_ERROR);

function download(string $url): string
{
    $curl = curl_init($url);
    curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 60, CURLOPT_USERAGENT => USER_AGENT]);
    $bytes = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    sleep(1);
    if ($status !== 200 || ! is_string($bytes)) {
        throw new RuntimeException("Download failed ({$status}): {$url}");
    }

    return $bytes;
}

/** Longest side at most 1600 px; JPEG quality lowered until the file is at most ~170 KB. */
function fit(string $bytes): array
{
    $image = @imagecreatefromstring($bytes) ?: throw new RuntimeException('Undecodable image.');
    [$width, $height] = [imagesx($image), imagesy($image)];
    $scale = min(1, 1600 / max($width, $height));
    if ($scale < 1) {
        $image = imagescale($image, (int) round($width * $scale), (int) round($height * $scale), IMG_BICUBIC);
        [$width, $height] = [imagesx($image), imagesy($image)];
    }
    foreach ([82, 78, 74, 70, 66, 62] as $quality) {
        ob_start();
        imagejpeg($image, null, $quality);
        $jpeg = (string) ob_get_clean();
        if (strlen($jpeg) <= 170_000) {
            break;
        }
    }

    return [$jpeg, $width, $height];
}

function licenceName(string $code, string $version): string
{
    return match ($code) {
        'cc0' => "CC0 {$version}",
        'pdm' => "Public Domain Mark {$version}",
        'by' => "CC BY {$version}",
        'by-sa' => "CC BY-SA {$version}",
        default => throw new RuntimeException("Unexpected licence {$code}"),
    };
}

$manifest = [];
foreach ($keep as $category => $count) {
    $approved = array_filter(
        $candidates,
        fn (array $candidate, string $id): bool => $candidate['category'] === $category && ! in_array($id, $dropped, true),
        ARRAY_FILTER_USE_BOTH,
    );
    $n = 0;
    foreach ($approved as $id => $candidate) {
        if ($n === $count) {
            break;
        }
        $photo = $candidate['photo'];
        try {
            [$jpeg, $width, $height] = fit(download($photo['url']));
        } catch (RuntimeException $failure) {
            echo "skipped {$id}: {$failure->getMessage()}\n";
            continue;
        }
        $key = sprintf('%s-%02d', $category, ++$n);
        file_put_contents("{$target}/{$key}.jpg", $jpeg);
        $manifest[$key] = [
            'category' => $category,
            'width' => $width,
            'height' => $height,
            'openverse_id' => $photo['id'],
            'title' => (string) $photo['title'],
            'source' => $photo['foreign_landing_url'],
            'photographer' => trim((string) $photo['creator']) ?: 'Unknown',
            'photographer_url' => $photo['creator_url'] ?: null,
            'licence' => licenceName($photo['license'], (string) $photo['license_version']),
            'licence_url' => $photo['license_url'],
        ];
        echo "{$key} {$width}x{$height} ".round(strlen($jpeg) / 1024)." KB ({$manifest[$key]['licence']})\n";
    }
    if ($n < $count) {
        throw new RuntimeException("{$category}: only {$n} usable approved candidates, {$count} needed.");
    }
}
ksort($manifest);
file_put_contents("{$target}/manifest.json", json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)."\n");

$rows = '';
foreach ($manifest as $key => $photo) {
    $creator = $photo['photographer_url'] ? "[{$photo['photographer']}]({$photo['photographer_url']})" : $photo['photographer'];
    $title = str_replace('|', '\\|', $photo['title']);
    $rows .= "| `{$key}` | {$title} | {$creator} | [{$photo['licence']}]({$photo['licence_url']}) | {$photo['source']} |\n";
}
file_put_contents("{$target}/CREDITS.md", <<<MD
# Demo photo credits

Openly licensed photos for the **dev-only** demo catalogue (`php artisan demo:seed`). They are never deployed: `app:verify-production-safety` fails on any media row that points at them.

They were found through [Openverse](https://openverse.org) and come from its sources (Flickr, Wikimedia Commons). Only licences that allow commercial use and modification were kept: CC0, the Public Domain Mark, CC BY and CC BY-SA. Each photo below is credited with its creator, its source and its licence, as CC BY and CC BY-SA require.

**Changes made:** every photo was resized so that its longest side is at most 1,600 px, and re-encoded as JPEG. The copies of CC BY-SA photos are shared under that same licence. `manifest.json` holds the same data in machine-readable form, with each photo's dimensions.

| Pool key | Title | Creator | Licence | Source |
|---|---|---|---|---|
{$rows}
MD);
echo count($manifest)." photos written.\n";
```

- [ ] **Step 4: Build the pool from the approved candidates**

```bash
sp="/c/Users/jtuku/AppData/Local/Temp/claude/D--laragon-www-drim-home/7e7a3585-3b0e-4ae9-bc10-49a184e38247/scratchpad"
mkdir -p /d/laragon/www/drim-home/database/seeders/demo-photos
php "$sp/openverse-build-pool.php" "$sp/openverse/candidates.json" "<ids the user dropped, comma-separated, or ->" /d/laragon/www/drim-home/database/seeders/demo-photos
du -sh /d/laragon/www/drim-home/database/seeders/demo-photos
```

Expected: `82 photos written.` and about 12 MB in total.

If a category throws because too few approved candidates downloaded cleanly, show the user that category's next candidates, or rerun Step 1 with other queries, and repeat.

- [ ] **Step 5: Write the credits test**

Create `tests/Feature/Media/DemoPhotoCreditsTest.php`:

```php
<?php

declare(strict_types=1);

/*
 * The demo photo pool (Phase C1, spec §4). Every photo is credited with its
 * creator, source and licence (CC BY and CC BY-SA require it), every credited
 * photo exists, and every file stays small enough for the repository to
 * carry the set.
 */

$directory = dirname(__DIR__, 3).'/database/seeders/demo-photos';

it('credits every photo in the pool, and pools only photos it credits', function () use ($directory): void {
    $files = array_map(fn (string $path): string => basename($path, '.jpg'), glob("{$directory}/*.jpg") ?: []);
    $manifest = json_decode((string) file_get_contents("{$directory}/manifest.json"), true, flags: JSON_THROW_ON_ERROR);
    $credits = (string) file_get_contents("{$directory}/CREDITS.md");
    sort($files);
    $keys = array_keys($manifest);
    sort($keys);

    expect($files)->toBe($keys)->and($files)->not->toBeEmpty();

    foreach ($manifest as $key => $photo) {
        expect($photo['source'])->toStartWith('https://')
            ->and($photo['licence'])->toMatch('/^(CC0|Public Domain Mark|CC BY|CC BY-SA) \d\.\d$/')
            ->and($photo['licence_url'])->toStartWith('https://creativecommons.org/')
            ->and($photo['photographer'])->not->toBe('')
            ->and($credits)->toContain("`{$key}`")
            ->and($credits)->toContain($photo['source']);

        if (str_starts_with($photo['licence'], 'CC BY')) {
            expect($photo['photographer'])->not->toBe('Unknown', "{$key} needs its creator credited");
        }
    }
});

it('keeps every photo within 1,600 px and 200 KB, at the size the manifest states', function () use ($directory): void {
    $manifest = json_decode((string) file_get_contents("{$directory}/manifest.json"), true, flags: JSON_THROW_ON_ERROR);

    foreach ($manifest as $key => $photo) {
        $path = "{$directory}/{$key}.jpg";
        [$width, $height] = getimagesize($path) ?: [0, 0];

        expect([$width, $height])->toBe([$photo['width'], $photo['height']], $key)
            ->and(max($width, $height))->toBeLessThanOrEqual(1600)
            ->and(filesize($path))->toBeLessThanOrEqual(200_000);
    }
});
```

Run: `php artisan test --compact tests/Feature/Media/DemoPhotoCreditsTest.php`
Expected: 2 passed.

Mutation proof:
1. Delete one row of `CREDITS.md`: the first test fails.
2. Set one CC BY photo's `photographer` to `Unknown`: the first test fails.
3. Change one `width` in `manifest.json`: the second test fails.

Restore all three.

- [ ] **Step 6: Commit**

```bash
git add database/seeders/demo-photos tests/Feature/Media/DemoPhotoCreditsTest.php
git commit -m "feat(demo): 82 openly licensed photos for the demo catalogue, credited

Found through Openverse (Flickr, Wikimedia Commons) and chosen from a contact
sheet the user approved. CC0, public domain, CC BY or CC BY-SA only; each
credited with creator, source and licence. Longest side ≤ 1600 px, about
150 KB each.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task B9: `demo:photos`, and a seed that uses the pool and no avatars

**Files:**
- Create: `database/seeders/Support/DemoPhotoPool.php`
- Create: `app/Console/Commands/BuildDemoPhotos.php`
- Modify: `app/Services/Media/MediaPipeline.php` (`writeDerivatives()` takes a path resolver and can skip existing files; new `buildPoolVariants()`)
- Modify: `database/seeders/DemoContentSeeder.php` (`seedPropertyMedia()`, `describeProfile()`)
- Modify: `app/Console/Commands/SeedDemoContent.php` (calls `demo:photos`)
- Modify: `tests/Pest.php` (`fakeImageProcessor()` helper)
- Modify: `tests/Feature/Console/SeedDemoContentTest.php` (fake disk and processor)
- Test: `tests/Feature/Media/DemoPhotoPoolTest.php` (new cases) and `tests/Feature/Database/DemoContentSeederTest.php` (new cases)

**Interfaces:**
- Consumes: `MediaPipeline::poolVariantPath()` (Task B7) and `manifest.json` (Task B8).
- Produces:
  - `DemoPhotoPool::photos(): array<string, array{category: string, width: int, height: int, ...}>`;
  - `DemoPhotoPool::directory(): string` and `DemoPhotoPool::sourcePath(string $key): string`;
  - `DemoPhotoPool::pick(string $propertyType, string $caption, int $listing, int $position): array{key: string, width: int, height: int}`;
  - `MediaPipeline::buildPoolVariants(string $poolKey, string $source): int`;
  - the command `demo:photos`.

- [ ] **Step 1: Add the test helper for a fast image processor**

Encoding about 500 real variants would take minutes. These tests check which files are written, not how they are encoded.

In `tests/Pest.php`, after `indexDefinitionsFor()`, add:

```php
/**
 * Binds an image processor that reads real dimensions but encodes nothing,
 * for tests about which variants are written rather than how (Phase C1).
 */
function fakeImageProcessor(): void
{
    app()->instance(ImageProcessor::class, new class implements ImageProcessor
    {
        public function dimensions(string $path): array
        {
            [$width, $height] = getimagesize($path) ?: [0, 0];

            return ['width' => $width, 'height' => $height];
        }

        public function encode(string $path, int $width, string $format, int $quality): string
        {
            return "{$format}@{$width}";
        }

        public function stripMetadata(string $path, int $quality): string
        {
            return 'original';
        }
    });
}
```

Add `use App\Services\Media\ImageProcessor;` to the imports of `tests/Pest.php`.

- [ ] **Step 2: Write the failing tests**

Append to `tests/Feature/Media/DemoPhotoPoolTest.php`:

```php
it('builds every pool photo\'s variants on the public disk, once', function (): void {
    fakeImageProcessor();

    $this->artisan('demo:photos')->assertSuccessful();

    foreach (DemoPhotoPool::photos() as $key => $photo) {
        foreach (config('media.widths') as $width) {
            $expected = $width <= $photo['width'] || $width === min(config('media.widths'));

            expect(Storage::disk('public')->exists("demo/{$key}/{$width}.webp"))->toBe($expected, "{$key} at {$width}");
        }
    }

    $this->artisan('demo:photos')->expectsOutputToContain('0 files written')->assertSuccessful();
});

it('refuses to build the pool in production', function (): void {
    app()->detectEnvironment(fn (): string => 'production');

    $this->artisan('demo:photos')->expectsOutputToContain('must never run in production')->assertFailed();

    expect(Storage::disk('public')->allFiles('demo'))->toBe([]);
});

it('picks the same photo for the same slot, from the category the caption names', function (): void {
    $kitchen = DemoPhotoPool::pick('Apartment', 'Cuisine', 12, 2);
    $facade = DemoPhotoPool::pick('House', 'Façade', 12, 0);
    $plot = DemoPhotoPool::pick('Land', 'Vue 1', 12, 0);

    expect($kitchen)->toBe(DemoPhotoPool::pick('Apartment', 'Cuisine', 12, 2))
        ->and(DemoPhotoPool::photos()[$kitchen['key']]['category'])->toBe('kitchen')
        ->and(DemoPhotoPool::photos()[$facade['key']]['category'])->toBe('exterior-house')
        ->and(DemoPhotoPool::photos()[$plot['key']]['category'])->toBe('land')
        ->and($kitchen['width'])->toBe(DemoPhotoPool::photos()[$kitchen['key']]['width']);
});
```

Add `use Database\Seeders\Support\DemoPhotoPool;` to that file's imports.

Append to `tests/Feature/Database/DemoContentSeederTest.php`:

```php
it('pools every demo photo and creates no avatar', function (): void {
    seedDemoReferenceData();
    seedDemoCatalogue(20);

    $photos = Media::query()->where('mediable_type', Property::class)->where('type', MediaType::IMAGE)->get();
    $videos = Media::query()->where('mediable_type', Property::class)->where('type', MediaType::VIDEO)->get();

    expect($photos)->not->toBeEmpty()
        ->and($photos->every(fn (Media $photo): bool => $photo->pool_key !== null
            && $photo->width === DemoPhotoPool::photos()[$photo->pool_key]['width']
            && $photo->height === DemoPhotoPool::photos()[$photo->pool_key]['height']))->toBeTrue()
        ->and($videos->every(fn (Media $video): bool => $video->pool_key === null))->toBeTrue()
        ->and(Media::query()->where('mediable_type', Profile::class)->count())->toBe(0)
        ->and(DB::table('profiles')->whereNotNull('avatar_media_id')->count())->toBe(0);
});
```

Add `use App\Models\Profile;` and `use Database\Seeders\Support\DemoPhotoPool;` to that file's imports if they are missing.

- [ ] **Step 3: Run them to make sure they fail**

Run: `php artisan test --compact tests/Feature/Media/DemoPhotoPoolTest.php tests/Feature/Database/DemoContentSeederTest.php`
Expected: FAIL. `DemoPhotoPool` does not exist, and there is no `demo:photos` command.

- [ ] **Step 4: Write `DemoPhotoPool`**

Create `database/seeders/Support/DemoPhotoPool.php`:

```php
<?php

declare(strict_types=1);

namespace Database\Seeders\Support;

use RuntimeException;

/**
 * The demo catalogue's stock photos (Phase C1, spec §4): 82 openly licensed photos (Openverse: CC0, public domain, CC BY, CC BY-SA) in
 * `database/seeders/demo-photos/`, shared by every demo media row through
 * `media.pool_key`.
 *
 * Which photo fills a slot is a function of the property type, the slot's
 * caption, the listing's seed and the position alone. So the 5,000-listing
 * catalogue comes out identical on every run, and every count the client's
 * tests assert stays put.
 */
final class DemoPhotoPool
{
    /** Where a residential listing's caption sends its photo. */
    private const ROOMS = [
        'Façade' => 'exterior', 'Extérieur' => 'exterior', 'Cour' => 'exterior',
        'Séjour' => 'living', 'Détail des finitions' => 'living',
        'Cuisine' => 'kitchen', 'Chambre' => 'bedroom', 'Salle de bain' => 'bathroom',
        'Entrée' => 'hallway', 'Couloir' => 'hallway', 'Balcon' => 'balcony',
        'Vue depuis la fenêtre' => 'view',
    ];

    /** The outside of each residential type. */
    private const EXTERIORS = [
        'Apartment' => 'exterior-apartment',
        'House' => 'exterior-house',
        'Studio' => 'exterior-small',
        'Room' => 'exterior-small',
    ];

    /** Non-residential types show their own kind of place at every position ("Vue 1", "Vue 2"…). */
    private const WHOLE_TYPE = ['Land' => 'land', 'Commercial' => 'commercial', 'Industrial' => 'industrial'];

    /** @var array<string, array{category: string, width: int, height: int, openverse_id: string, title: string, source: string, photographer: string, photographer_url: string|null, licence: string, licence_url: string}>|null */
    private static ?array $photos = null;

    /**
     * Every pool photo, keyed by pool key (`kitchen-03`).
     *
     * @return array<string, array{category: string, width: int, height: int, openverse_id: string, title: string, source: string, photographer: string, photographer_url: string|null, licence: string, licence_url: string}>
     */
    public static function photos(): array
    {
        return self::$photos ??= json_decode(
            (string) file_get_contents(self::directory().'/manifest.json'),
            true,
            flags: JSON_THROW_ON_ERROR,
        );
    }

    public static function directory(): string
    {
        return database_path('seeders/demo-photos');
    }

    public static function sourcePath(string $key): string
    {
        return self::directory()."/{$key}.jpg";
    }

    /**
     * The pool photo for one photo slot of one listing.
     *
     * @return array{key: string, width: int, height: int}
     */
    public static function pick(string $propertyType, string $caption, int $listing, int $position): array
    {
        $category = self::WHOLE_TYPE[$propertyType] ?? self::roomCategory($propertyType, $caption);

        $keys = array_keys(array_filter(self::photos(), fn (array $photo): bool => $photo['category'] === $category));
        sort($keys);

        if ($keys === []) {
            throw new RuntimeException("The demo photo pool has no {$category} photo.");
        }

        $key = $keys[($listing * 7 + $position * 3) % count($keys)];

        return ['key' => $key, 'width' => self::photos()[$key]['width'], 'height' => self::photos()[$key]['height']];
    }

    private static function roomCategory(string $propertyType, string $caption): string
    {
        $room = self::ROOMS[$caption] ?? throw new RuntimeException("No demo photo category for the caption '{$caption}'.");

        if ($room !== 'exterior') {
            return $room;
        }

        return self::EXTERIORS[$propertyType] ?? throw new RuntimeException("No demo exterior for the type '{$propertyType}'.");
    }
}
```

- [ ] **Step 5: Let the pipeline build pool variants with its own ladder**

In `app/Services/Media/MediaPipeline.php`:

1. Add `use Closure;` to the imports.
2. In `process()`, change `$this->writeDerivatives($media, $source, $dimensions['width']);` to:

```php
        $this->writeDerivatives(
            fn (int $width, string $format): string => self::variantPath($media, $width, $format),
            $source,
            $dimensions['width'],
        );
```

3. Replace `writeDerivatives()` with:

```php
    /**
     * Encode the ladder: every configured width the source reaches, in every
     * format, and the smallest rung at the source's own width when the source
     * is narrower than all of them.
     *
     * @param  Closure(int, string): string  $pathFor  where a width and format are stored
     * @param  bool  $skipExisting  keep variants already on the disk (the demo pool)
     * @return int how many files were written
     */
    private function writeDerivatives(Closure $pathFor, string $source, int $sourceWidth, bool $skipExisting = false): int
    {
        $disk = Storage::disk(config('media.disks.derivatives'));
        $quality = (array) config('media.quality');
        $smallest = min((array) config('media.widths'));
        $written = 0;

        foreach ((array) config('media.widths') as $width) {
            // Skip rungs above the source rather than upscaling into them: a
            // 500px photo has no 1600px version worth serving, and writing one
            // costs storage to deliver a worse image. A source narrower than
            // every rung would otherwise produce nothing at all, so the
            // smallest rung is written at the source's own size.
            if ($sourceWidth < $width && $width !== $smallest) {
                continue;
            }

            foreach ((array) config('media.formats') as $format) {
                $path = $pathFor((int) $width, (string) $format);

                if ($skipExisting && $disk->exists($path)) {
                    continue;
                }

                $disk->put($path, $this->processor->encode($source, min($width, $sourceWidth), $format, (int) ($quality[$format] ?? 82)));
                $written++;
            }
        }

        return $written;
    }

    /**
     * Build one demo pool photo's variants (`demo:photos`, dev only), with the
     * same ladder and encoder an upload gets, so demo pages look like
     * production. Variants already on the disk are kept, so a restored CI
     * cache costs nothing.
     *
     * @return int how many files were written
     */
    public function buildPoolVariants(string $poolKey, string $source): int
    {
        return $this->writeDerivatives(
            fn (int $width, string $format): string => self::poolVariantPath($poolKey, $width, $format),
            $source,
            $this->processor->dimensions($source)['width'],
            skipExisting: true,
        );
    }
```

This keeps the ladder's behaviour exactly as before:
- A rung no wider than the source is encoded at that rung's width (`min($width, $sourceWidth)` is `$width`).
- A rung wider than the source is skipped, except the smallest rung. That rung is written only when the source is narrower than it, and is encoded at the source's own width, as the old second loop did.

The existing `MediaPipelineTest` must stay green: Step 8 runs it.

- [ ] **Step 6: The `demo:photos` command**

Create `app/Console/Commands/BuildDemoPhotos.php`:

```php
<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\Media\MediaPipeline;
use Database\Seeders\Support\DemoPhotoPool;
use Illuminate\Console\Command;

/**
 * Builds the demo photo pool's variants on the derivatives disk (Phase C1).
 *
 * The originals are committed (`database/seeders/demo-photos/`); the variants
 * never are. They are built here by the production pipeline, so demo pages
 * show exactly what an upload would produce. `demo:seed` runs this; CI caches
 * the result, keyed on the originals.
 */
class BuildDemoPhotos extends Command
{
    protected $signature = 'demo:photos';

    protected $description = 'Build the demo photo pool\'s variants (dev only)';

    public function handle(MediaPipeline $pipeline): int
    {
        if (app()->environment('production')) {
            $this->error('demo:photos must never run in production.');

            return self::FAILURE;
        }

        $written = 0;

        foreach (array_keys(DemoPhotoPool::photos()) as $key) {
            $written += $pipeline->buildPoolVariants($key, DemoPhotoPool::sourcePath($key));
        }

        $this->info("Demo photo pool ready: {$written} files written.");

        return self::SUCCESS;
    }
}
```

In `SeedDemoContent::handle()`, after `$catalogue->batch(fn () => $seeder->run());`, add:

```php
        // The pooled photos need their variants; existing ones are kept.
        $this->call('demo:photos');
```

- [ ] **Step 7: Seed pooled photos, and no avatars**

In `database/seeders/DemoContentSeeder.php`:

1. Add `use Database\Seeders\Support\DemoPhotoPool;`.
2. Replace the loop body of `seedPropertyMedia()`, keeping its docblock:

```php
        for ($position = 0; $position < $mediaCount; $position++) {
            $isVideo = $hasVideo && $position === 0;
            $caption = $isVideo ? 'Visite en vidéo' : $this->captionFor($propertyType, $position);
            // Real stock photos, shared through the pool (Phase C1); their own dimensions decide portrait or landscape.
            $photo = $isVideo ? null : DemoPhotoPool::pick($propertyType->name, $caption, $i, $position);

            $factory = $isVideo ? Media::factory()->video() : Media::factory();

            $factory->create([
                'mediable_type' => Property::class,
                'mediable_id' => $property->id,
                'url' => "properties/{$property->uuid}/{$position}.".($isVideo ? 'mp4' : 'jpg'),
                'alt_text' => $caption,
                'is_primary' => $position === $cover,
                'order' => $position,
                'pool_key' => $photo['key'] ?? null,
                'processed_at' => $isVideo ? null : Carbon::now(),
                'width' => $photo['width'] ?? null,
                'height' => $photo['height'] ?? null,
            ]);
        }
```

3. In `describeProfile()`, delete everything from `if ($n % 2 === 0) {` to the end of the method, `forceFill(['avatar_media_id' => …])` included. Replace its docblock with:

```php
    /**
     * Agency and bio on overlapping subsets (every fourth agent is
     * independent, every third has no bio), so the agent card meets each
     * combination it has to lay out.
     *
     * No avatar photos (Phase C1). A stock portrait would present a real
     * person's face as a fictional agent, and the old avatar rows had no
     * files. The card shows initials.
     */
```

4. If `MediaPipeline` is no longer used in the seeder, remove its import. Run `grep -n "MediaPipeline" database/seeders/DemoContentSeeder.php` to check.

- [ ] **Step 8: Keep the command test fast and off the real disk**

In `tests/Feature/Console/SeedDemoContentTest.php`, extend `beforeEach`:

```php
beforeEach(function (): void {
    $this->seed([LocationSeeder::class, AmenityCategorySeeder::class, AmenitySeeder::class]);
    // demo:seed builds the photo pool; keep it off the real disk and skip real encoding.
    Storage::fake('public');
    fakeImageProcessor();
});
```

Add `use Illuminate\Support\Facades\Storage;`. In `seeds the requested number of listings`, add `->expectsOutputToContain('Demo photo pool ready')` before `->assertExitCode(...)`.

- [ ] **Step 9: Run every touched suite, then the whole suite**

Run: `php artisan test --compact tests/Feature/Media tests/Feature/Database tests/Feature/Console`
Expected: all green. That includes the existing `MediaPipelineTest`, which proves the ladder refactor changed nothing, and `reproduces listings, media and agents exactly on repeated runs`, which proves pooling is deterministic.

Run: `php artisan test --compact`
Expected: all green.

- [ ] **Step 10: Prove the tests discriminate** (restore each change after watching it fail)

| Mutation | Test that must FAIL |
|---|---|
| Drop `&& $width !== $smallest` from `writeDerivatives()` | `MediaPipelineTest` (narrow source) |
| Pass `skipExisting: false` in `buildPoolVariants()` | `builds every pool photo's variants…, once` |
| Replace `$listing * 7 + $position * 3` with `random_int(0, 99)` | `reproduces listings, media and agents exactly…` |
| Map `'Cuisine' => 'living'` | `picks the same photo for the same slot…` |
| Restore the avatar block in `describeProfile()` | `pools every demo photo and creates no avatar` |
| Remove the production check from `BuildDemoPhotos` | `refuses to build the pool in production` |

- [ ] **Step 11: Build the real pool locally and look at it**

```bash
php artisan demo:photos
php artisan migrate:fresh --seed && php artisan demo:seed
```

Expected: about 410 files written the first time (82 photos × 2 formats × the rungs each reaches). Then open `https://drim-home.test/storage/demo/kitchen-01/800.webp` in a browser: the photo shows. If `storage:link` was never run locally, run `php artisan storage:link` first.

- [ ] **Step 12: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add database/seeders/Support/DemoPhotoPool.php app/Console/Commands/BuildDemoPhotos.php app/Console/Commands/SeedDemoContent.php app/Services/Media/MediaPipeline.php database/seeders/DemoContentSeeder.php tests
git commit -m "feat(demo): demo:photos builds the pool with the production pipeline; the seed uses it

Every demo photo slot points at a pool photo chosen from its type and caption,
deterministically. No avatar rows: a stranger's face must not represent a
fictional agent, and those rows had no files.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task B10: Changelogs, then the second backend PR

- [ ] **Step 1: Run the whole gate**

Run: `vendor/bin/pint --format agent && php artisan test --compact`
Expected: clean and green. Note the counts.

- [ ] **Step 2: devLog entry** (on top, same format as Task B6)

```markdown
## [2026-10-16] Phase C1, demo photos

**Scope:** `feat/c1-demo-photos`. Migration `add_pool_key_to_media_table`; `Media::isPooled()`; `MediaPipeline` (`poolVariantPath`, `buildPoolVariants`, `writeDerivatives` takes a path resolver); `MediaVisibilityService::conceal()`; `VerifyProductionSafety` check 8; new `DemoPhotoPool`, `demo:photos`; `DemoContentSeeder`. Suite **<before> → <after>**, all green.

### Why

The client app leaves its fixtures for this API, and the fixtures' placeholder images go with them. The demo catalogue needed real photos without a file per media row: about 37,500 rows would mean about 225,000 files.

### What

- **The pool.** 82 openly licensed photos found through Openverse (CC0, public domain, CC BY, CC BY-SA; each credited with creator, source and licence in `CREDITS.md`), committed under `database/seeders/demo-photos/`.
  - `media.pool_key` points a demo row at one of them.
  - `variantPath()` resolves a pooled row to `demo/{key}/{w}.{fmt}`.
  - `demo:photos` builds the variants with the production ladder and encoder, keeping existing files. `demo:seed` runs it.
- **Guards.** Concealing a pooled row flips its flag and never moves the shared files. `app:verify-production-safety` fails on any pooled row. A test pins that deleting a pooled row never deletes the pool, which the fix for #202 must keep.
- **No demo avatars.** A stock portrait would present a real person as a fictional agent; the card shows initials.
- **Deterministic.** The photo for a slot depends on the type, caption, listing seed and position alone; repeated runs stay byte-identical.

### Tests

`DemoPhotoPoolTest`, `DemoMediaSafetyTest`, `DemoPhotoCreditsTest`, and new cases in `DemoContentSeederTest`. Each was proven by breaking the line it protects.

---
```

- [ ] **Step 3: prodLog entry**

```markdown
## [2026-10-16] Phase C1, demo photos

### TL;DR

**One additive migration (nullable column, metadata-only on PostgreSQL), no env var.**

### Pre-deployment checklist

1. `php artisan migrate`: adds `media.pool_key` (nullable, no index, no rewrite).
2. `php artisan app:verify-production-safety` now also fails if any media row carries a `pool_key`. That means demo data has reached the database.

### Notes

- `demo:photos` and `demo:seed` are dev-only and refuse to run in production. The 12 MB of demo photos ship in the repository but are never served in production.

---
```

- [ ] **Step 4: Commit, push and open the PR**

```bash
git add plan/changelog/devLog.md plan/changelog/prodLog.md
git commit -m "docs(changelog): Phase C1, demo photos

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -u origin feat/c1-demo-photos
gh pr create --base main --title "Phase C1: real demo photos through a shared pool" --body "$(cat <<'EOF'
## Summary
- 82 openly licensed photos from Openverse (CC0, public domain, CC BY, CC BY-SA; each credited), chosen by the user from a contact sheet.
- `media.pool_key` lets the ~37,500 demo media rows share them. `demo:photos` builds their variants with the production pipeline.
- Guards: concealing a pooled row never moves the pool; `app:verify-production-safety` fails on any pooled row; a test pins that deleting one never deletes the pool (keep it when fixing #202).
- The demo seed creates no avatars.

Spec: `drim-home-fo/docs/superpowers/specs/2026-10-16-client-app-phase-c1-live-data-design.md` §4.

## Test plan
- [ ] CI green
- [ ] Locally: `php artisan migrate:fresh --seed && php artisan demo:seed`, then a listing's photos load from `/storage/demo/…`

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

Report the link and wait for CI. **Do not merge.** The client part starts once the user has merged both backend PRs, or on their go-ahead to develop against the open branches.

---

# Part 3: client PR (`drim-home-fo`)

### Task C0: Branch, and a local Laravel to develop against

**Prerequisites:**
- Both backend PRs are merged, or the user agreed to develop against their branches.
- Laragon serves `drim-home.test`, with Redis and phpredis (Task B0).

- [ ] **Step 1: Bring the backend up to date and seed it**

```bash
cd /d/laragon/www/drim-home && git switch main && git pull
php artisan migrate:fresh --seed && php artisan demo:seed && php artisan storage:link
```

Expected: `Seeded 5000 listings.`, then `Demo photo pool ready: … files written.` The seed is deterministic, so this is the same catalogue the fixtures were captured from (spec §4).

- [ ] **Step 2: Raise the backend's local rate limits**

Every browser test runs from one machine. In the backend's local `.env`, set:

```dotenv
API_RATE_LIMIT_PER_MINUTE=100000
PUBLIC_RATE_LIMIT_PER_MINUTE=100000
API_RATE_LIMIT_PER_IP_PER_MINUTE=1000000
```

Then run `php artisan config:clear`.

- [ ] **Step 3: Branch the client**

```bash
cd /d/laragon/www/drim-home-fo && git switch main && git pull && git switch -c feat/c1-live-data
```

---

### Task C1: Mapping Laravel's failures to the Nuxt server's answers

**Files:**
- Create: `server/utils/upstream.ts`
- Test: `test/unit/upstream.test.ts`

**Interfaces:**
- Produces, for Task C3:
  - `type UpstreamOutcome`, one of `{ kind: 'response', status, body, retryAfter }`, `{ kind: 'timeout' }` or `{ kind: 'unreachable' }`;
  - `interface UpstreamErrorData { message?, code?, errors?, meta?, retry_after? }`;
  - `upstreamError(outcome): H3Error<UpstreamErrorData>`;
  - `upstreamLogLine(method, path, outcome, durationMs): string`;
  - `isUpstreamFailure(outcome): boolean`.

The file imports `createError` from `h3` explicitly, as `fixture-path.ts` does, so the unit project can load it without Nitro.

- [ ] **Step 1: Write the failing test**

Create `test/unit/upstream.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { isUpstreamFailure, upstreamError, upstreamLogLine, type UpstreamOutcome } from '../../server/utils/upstream'

const answered = (status: number, body: unknown = {}, retryAfter: string | null = null): UpstreamOutcome =>
  ({ kind: 'response', status, body, retryAfter })

describe('upstreamError', () => {
  it('turns any Laravel 5xx into 502, and passes none of its body on', () => {
    for (const outcome of [answered(500, { message: 'Server Error' }), answered(503), answered(500, '<html><body>Whoops</body></html>')]) {
      const error = upstreamError(outcome)
      expect(error.statusCode).toBe(502)
      expect(error.data).toBeUndefined()
    }
  })

  it('answers 503 when Laravel cannot be reached, and 504 when it is too slow', () => {
    expect(upstreamError({ kind: 'unreachable' }).statusCode).toBe(503)
    expect(upstreamError({ kind: 'timeout' }).statusCode).toBe(504)
  })

  it('passes a 4xx through with Laravel\'s own fields, and nothing else', () => {
    const error = upstreamError(answered(422, {
      message: 'Invalid', code: 'listing.bad', errors: { price: ['Too low.'] }, meta: { limit: 3 }, trace: ['/var/www/app.php'],
    }))
    expect(error.statusCode).toBe(422)
    expect(error.data).toEqual({ message: 'Invalid', code: 'listing.bad', errors: { price: ['Too low.'] }, meta: { limit: 3 } })
  })

  it('passes a 4xx whose body is not JSON through with no fields', () => {
    const error = upstreamError(answered(404, 'Not Found'))
    expect(error.statusCode).toBe(404)
    expect(error.data).toEqual({})
  })

  it('keeps a rate limit\'s Retry-After, and invents none', () => {
    expect(upstreamError(answered(429, { message: 'Too Many Attempts.' }, '17')).data)
      .toEqual({ message: 'Too Many Attempts.', retry_after: '17' })
    expect(upstreamError(answered(429, { message: 'Too Many Attempts.' })).data)
      .toEqual({ message: 'Too Many Attempts.' })
  })
})

describe('upstreamLogLine', () => {
  it('names the method, the path without its query, the outcome and the time', () => {
    expect(upstreamLogLine('GET', '/listings?location_id=abc&max_price=1', answered(502), 123.4)).toBe('[laravel] GET /listings 502 123ms')
    expect(upstreamLogLine('GET', '/listings', { kind: 'timeout' }, 8000)).toBe('[laravel] GET /listings timeout 8000ms')
  })
})

describe('isUpstreamFailure', () => {
  it('counts Laravel failing, the link failing and throttling, not a visitor\'s 404 or 422', () => {
    const failures: UpstreamOutcome[] = [answered(500), answered(429), { kind: 'timeout' }, { kind: 'unreachable' }]
    expect(failures.every(isUpstreamFailure)).toBe(true)
    expect([answered(404), answered(422)].some(isUpstreamFailure)).toBe(false)
  })
})
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npm run test:unit -- test/unit/upstream.test.ts`
Expected: FAIL, because `server/utils/upstream` does not exist.

- [ ] **Step 3: Write `server/utils/upstream.ts`**

```ts
import { createError, type H3Error } from 'h3'

/** What a call to Laravel came back with, or that nothing came back. */
export type UpstreamOutcome =
  | { kind: 'response', status: number, body: unknown, retryAfter: string | null }
  | { kind: 'timeout' }
  | { kind: 'unreachable' }

/** Laravel's error fields that travel on to the page. C2's forms and C5's gates read them as they are. */
export interface UpstreamErrorData {
  message?: string
  code?: string
  errors?: Record<string, string[]>
  meta?: Record<string, unknown>
  /** Seconds, from the Retry-After of a 429. */
  retry_after?: string
}

/**
 * The error the Nuxt server answers for a failed call to Laravel (spec §3).
 *
 * A 4xx keeps its status and Laravel's own fields, so a later form can show
 * Laravel's field errors as they are; a 429 keeps its Retry-After. A 5xx, a
 * Laravel that cannot be reached and one that is too slow become gateway
 * errors: what failed was upstream, not the visitor's request, and Laravel's
 * own error page is never passed on.
 */
export function upstreamError(outcome: UpstreamOutcome): H3Error<UpstreamErrorData> {
  if (outcome.kind === 'timeout') {
    return createError({ statusCode: 504, statusMessage: 'Upstream timeout' })
  }
  if (outcome.kind === 'unreachable') {
    return createError({ statusCode: 503, statusMessage: 'Upstream unreachable' })
  }
  if (outcome.status >= 500) {
    return createError({ statusCode: 502, statusMessage: 'Upstream error' })
  }
  const data = laravelErrorData(outcome.body)
  if (outcome.status === 429 && outcome.retryAfter !== null) {
    data.retry_after = outcome.retryAfter
  }
  return createError<UpstreamErrorData>({ statusCode: outcome.status, statusMessage: 'Upstream refused', data })
}

/**
 * One line per failed call for the server log: the method, the path without
 * its query, what happened and how long it took (#28 item 5). Never a header,
 * a cookie or a token, and no query string, which carries what a visitor typed.
 */
export function upstreamLogLine(method: string, path: string, outcome: UpstreamOutcome, durationMs: number): string {
  const what = outcome.kind === 'response' ? String(outcome.status) : outcome.kind
  return `[laravel] ${method} ${path.split('?')[0]} ${what} ${Math.round(durationMs)}ms`
}

/** Worth a log line: Laravel or the link failed, or a visitor was throttled. A 404 or a 422 is an answer, not a failure. */
export function isUpstreamFailure(outcome: UpstreamOutcome): boolean {
  return outcome.kind !== 'response' || outcome.status >= 500 || outcome.status === 429
}

/** Laravel's error fields, picked from a body that may be anything: JSON, an HTML error page, nothing. */
function laravelErrorData(body: unknown): UpstreamErrorData {
  const data: UpstreamErrorData = {}
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return data
  }
  const { message, code, errors, meta } = body as Record<string, unknown>
  if (typeof message === 'string') {
    data.message = message
  }
  if (typeof code === 'string') {
    data.code = code
  }
  if (isFieldErrors(errors)) {
    data.errors = errors
  }
  if (typeof meta === 'object' && meta !== null && !Array.isArray(meta)) {
    data.meta = meta as Record<string, unknown>
  }
  return data
}

function isFieldErrors(value: unknown): value is Record<string, string[]> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.values(value).every(list => Array.isArray(list) && list.every(item => typeof item === 'string'))
}
```

- [ ] **Step 4: Run it to make sure it passes, then typecheck**

Run: `npm run test:unit -- test/unit/upstream.test.ts && npm run typecheck`
Expected: PASS; no type errors.

- [ ] **Step 5: Prove the tests discriminate** (restore each change after watching it fail)

| Mutation | Test that must FAIL |
|---|---|
| Return `createError({ statusCode: outcome.status })` for 5xx | `turns any Laravel 5xx into 502…` |
| Use `const data = { ...(outcome.body as object) }` | `…Laravel's own fields, and nothing else` |
| Default `retry_after` to `'60'` | `keeps a rate limit's Retry-After, and invents none` |
| Log `path` with its query | `upstreamLogLine` |

- [ ] **Step 6: Commit**

```bash
git add server/utils/upstream.ts test/unit/upstream.test.ts
git commit -m "feat(server): map Laravel's failures to gateway statuses

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task C2: The visitor, worked out once per request

**Files:**
- Create: `server/utils/visitor.ts`
- Create: `server/middleware/visitor.ts`
- Test: `test/unit/visitor.test.ts` (the helpers; Task C3 proves the middleware end to end)

**Interfaces:**
- Produces, for Task C3:
  - `interface Visitor { ip, deviceId, userAgent, acceptLanguage }` (all strings);
  - `event.context.visitor: Visitor`, typed through h3's `H3EventContext`;
  - the constants `DEVICE_COOKIE = '__Host-drym_did'`, `VISITOR_HEADER = 'x-drym-visitor'` and `VISITOR_KEY_HEADER = 'x-drym-visitor-key'`;
  - `deviceIdFrom(cookie)`, `normaliseIp(ip)` and `inheritedVisitor(headers)`.

**Why headers, not context** (verified while planning): Nitro gives an in-process call only the outer event's `_platform` and `waitUntil` (`nitropack/dist/runtime/internal/app.mjs:47-59`), and that call has no socket, so no IP. `useRequestFetch()` and `useFetch()` on the server forward the incoming request's headers (h3 `getProxyRequestHeaders`). The outer request therefore writes the visitor into its own headers, signed with a key that only this process holds.

- [ ] **Step 1: Write the failing test**

Create `test/unit/visitor.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { deviceIdFrom, inheritedVisitor, INTERNAL_VISITOR_KEY, normaliseIp, VISITOR_HEADER, VISITOR_KEY_HEADER } from '../../server/utils/visitor'

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('deviceIdFrom', () => {
  it('keeps a device id this server issued', () => {
    const id = randomUUID()
    expect(deviceIdFrom(id)).toEqual({ id, isNew: false })
  })

  it('issues a new one when the cookie is missing, tampered or not ours', () => {
    for (const cookie of [undefined, '', 'not-a-uuid', 'F47AC10B-58CC-4372-A567-0E02B2C3D479', '00000000-0000-1000-8000-000000000000', `${randomUUID()};x`]) {
      const device = deviceIdFrom(cookie)
      expect(device.isNew, String(cookie)).toBe(true)
      expect(device.id).toMatch(V4)
      expect(device.id).not.toBe(cookie)
    }
  })
})

describe('normaliseIp', () => {
  it('unwraps an IPv4 address from its IPv6 mapping, and leaves the rest alone', () => {
    expect(normaliseIp('::ffff:203.0.113.7')).toBe('203.0.113.7')
    expect(normaliseIp('2001:db8::1')).toBe('2001:db8::1')
    expect(normaliseIp(undefined)).toBe('')
  })
})

describe('inheritedVisitor', () => {
  const visitor = { ip: '203.0.113.7', deviceId: randomUUID(), userAgent: 'Mozilla/5.0', acceptLanguage: 'fr-CM' }
  const carrying = (key: string | undefined, body: string) => ({ [VISITOR_KEY_HEADER]: key, [VISITOR_HEADER]: body })

  it('believes the visitor an in-process call carries with this process\'s key', () => {
    expect(inheritedVisitor(carrying(INTERNAL_VISITOR_KEY, JSON.stringify(visitor)))).toEqual(visitor)
  })

  it('believes nothing without the key, with a wrong key, broken JSON or the wrong shape', () => {
    expect(inheritedVisitor(carrying(undefined, JSON.stringify(visitor)))).toBeNull()
    expect(inheritedVisitor(carrying(randomUUID(), JSON.stringify(visitor)))).toBeNull()
    expect(inheritedVisitor(carrying(INTERNAL_VISITOR_KEY, '{nope'))).toBeNull()
    expect(inheritedVisitor(carrying(INTERNAL_VISITOR_KEY, JSON.stringify({ ...visitor, deviceId: 'forged' })))).toBeNull()
    expect(inheritedVisitor({})).toBeNull()
  })
})
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npm run test:unit -- test/unit/visitor.test.ts`
Expected: FAIL, because the module does not exist.

- [ ] **Step 3: Write `server/utils/visitor.ts`**

```ts
import { randomUUID } from 'node:crypto'

/** Who is asking, as Laravel must see it: never the Nuxt server itself (spec §1). */
export interface Visitor {
  ip: string
  deviceId: string
  userAgent: string
  acceptLanguage: string
}

/**
 * The device id cookie. HttpOnly, Secure, SameSite=Lax, a year long. The
 * `__Host-` prefix forces Secure and Path=/ and forbids a Domain, so no
 * sibling subdomain can plant or overwrite it. It grants nothing: at worst a
 * forged request spends its owner's rate-limit budget.
 */
export const DEVICE_COOKIE = '__Host-drym_did'
export const DEVICE_COOKIE_MAX_AGE = 31_536_000

/** The visitor, written into the request's own headers so in-process calls inherit it (server/middleware/visitor.ts). */
export const VISITOR_HEADER = 'x-drym-visitor'
export const VISITOR_KEY_HEADER = 'x-drym-visitor-key'

/** Known to this process alone, and new on every start: it proves an in-process call came from this server. */
export const INTERNAL_VISITOR_KEY = randomUUID()

const DEVICE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** The device id the cookie holds, or a new one when it is missing or not one this server issued (a lowercase UUID v4). */
export function deviceIdFrom(cookie: string | undefined): { id: string, isNew: boolean } {
  return cookie !== undefined && DEVICE_ID.test(cookie)
    ? { id: cookie, isNew: false }
    : { id: randomUUID(), isNew: true }
}

/** Node reports an IPv4 visitor on a dual-stack socket as `::ffff:203.0.113.7`; Laravel wants the plain address. */
export function normaliseIp(ip: string | undefined): string {
  return (ip ?? '').replace(/^::ffff:/, '')
}

/** The visitor an in-process call carries, believed only with this process's key; null for anything else. */
export function inheritedVisitor(headers: Record<string, string | string[] | undefined>): Visitor | null {
  const body = headers[VISITOR_HEADER]
  if (headers[VISITOR_KEY_HEADER] !== INTERNAL_VISITOR_KEY || typeof body !== 'string') {
    return null
  }
  try {
    const value: unknown = JSON.parse(body)
    return isVisitor(value) ? value : null
  } catch {
    return null
  }
}

function isVisitor(value: unknown): value is Visitor {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const { ip, deviceId, userAgent, acceptLanguage } = value as Record<string, unknown>
  return typeof ip === 'string' && typeof deviceId === 'string' && DEVICE_ID.test(deviceId)
    && typeof userAgent === 'string' && typeof acceptLanguage === 'string'
}

declare module 'h3' {
  interface H3EventContext {
    /** Set on every request by server/middleware/visitor.ts. */
    visitor: Visitor
  }
}
```

- [ ] **Step 4: Write the middleware**

Create `server/middleware/visitor.ts`:

```ts
import type { IncomingHttpHeaders } from 'node:http'
import type { H3Event } from 'h3'
import type { Visitor } from '../utils/visitor'

/**
 * Works out who the visitor is, once per request, for every call to Laravel
 * (spec §1): the IP, a device id, the User-Agent and the Accept-Language.
 *
 * A page rendered on the server reaches our own /api routes through an
 * in-process call. That call has no socket, so no IP, and Nitro does not hand
 * it the outer request's context. So the outer request writes the visitor
 * into its own headers, which useRequestFetch() and useFetch() forward, signed
 * with a key only this process knows, and the inner request believes them
 * only with that key. Copies a visitor sends of those two headers are
 * stripped before anything reads them.
 */
export default defineEventHandler((event) => {
  const headers = event.node.req.headers
  const inherited = inheritedVisitor(headers)
  delete headers[VISITOR_HEADER]
  delete headers[VISITOR_KEY_HEADER]

  const visitor = inherited ?? visitorOf(event)
  event.context.visitor = visitor
  passOn(headers, visitor)
})

function visitorOf(event: H3Event): Visitor {
  const device = deviceIdFrom(getCookie(event, DEVICE_COOKIE))
  if (device.isNew) {
    setCookie(event, DEVICE_COOKIE, device.id, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: DEVICE_COOKIE_MAX_AGE })
  }
  return {
    // X-Forwarded-For only behind a reverse proxy we run (NUXT_TRUST_PROXY), or anyone could choose their IP through us.
    ip: normaliseIp(getRequestIP(event, { xForwardedFor: Boolean(useRuntimeConfig(event).trustProxy) })),
    deviceId: device.id,
    userAgent: getHeader(event, 'user-agent') ?? '',
    acceptLanguage: getHeader(event, 'accept-language') ?? '',
  }
}

function passOn(headers: IncomingHttpHeaders, visitor: Visitor): void {
  headers[VISITOR_HEADER] = JSON.stringify(visitor)
  headers[VISITOR_KEY_HEADER] = INTERNAL_VISITOR_KEY
}
```

`trustProxy` is added to `runtimeConfig` in Task C3. Until then, `useRuntimeConfig(event).trustProxy` is `undefined`, which `Boolean()` makes `false`.

- [ ] **Step 5: Run the tests and typecheck**

Run: `npm run test:unit -- test/unit/visitor.test.ts && npm run typecheck`
Expected: PASS and no type errors. The middleware is proven end to end in Task C3, once routes call Laravel.

- [ ] **Step 6: Prove the tests discriminate** (restore each change after watching it fail)

| Mutation | Test that must FAIL |
|---|---|
| Make `DEVICE_ID` case-insensitive (`/…/i`) | `issues a new one when the cookie is missing, tampered or not ours` |
| Drop the key comparison in `inheritedVisitor()` | `believes nothing without the key…` |
| Drop `DEVICE_ID.test(deviceId)` from `isVisitor()` | `believes nothing … the wrong shape` |

- [ ] **Step 7: Commit**

```bash
git add server/utils/visitor.ts server/middleware/visitor.ts test/unit/visitor.test.ts
git commit -m "feat(server): work out the visitor once per request, device cookie included

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task C3: `laravel()`, and the six routes on the live API

**Files:**
- Create: `server/utils/laravel.ts`
- Modify: `server/api/amenities.get.ts`, `server/api/property-types.get.ts`, `server/api/locations/tree.get.ts`, `server/api/listings/index.get.ts`, `server/api/listings/map.get.ts`, `server/api/listings/[id].get.ts`
- Modify: `nuxt.config.ts` (`runtimeConfig`, `mediaOrigin`, CSP `img-src`)
- Modify: `app/pages/recherche.vue` (`useRequestFetch()` instead of `$fetch`; #28 item 7)
- Create: `test/e2e/upstream-proxy.ts`
- Rewrite: `test/e2e/api.test.ts`
- Modify: `test/browser/security.spec.ts`, `test/browser/support.ts`, `test/browser/search.spec.ts`, `test/browser/listing.spec.ts`, `test/browser/gates.spec.ts` (the "uncaptured" state no longer exists)

**Interfaces:**
- Consumes: `upstreamError`, `upstreamLogLine`, `isUpstreamFailure` and `UpstreamOutcome` (Task C1); `event.context.visitor` (Task C2); `toApiQuery`, `toMapQuery`, `parseSearchQuery` and `isUuid` (`shared/utils/search-query.ts`).
- Produces:
  - `laravel<T>(event: H3Event, path: string, query?: string): Promise<T>`;
  - runtime config `apiBase`, `apiTimeoutMs` and `trustProxy`;
  - the build-time env `NUXT_MEDIA_ORIGIN`;
  - `startUpstreamProxy(target): Promise<UpstreamProxy>` for Task C4's e2e tests.

- [ ] **Step 1: Write the proxy the e2e suite watches Laravel through**

Create `test/e2e/upstream-proxy.ts`:

```ts
import { createServer, request as httpRequest, type IncomingHttpHeaders } from 'node:http'
import { request as httpsRequest } from 'node:https'
import type { AddressInfo } from 'node:net'

/** The ways a path can be made to fail, as Laravel or the link can fail. */
export type Failure = 'error-500' | 'html-500' | 'throttled' | 'throttled-bare' | 'reset' | 'hang'

export interface SeenRequest { url: string, headers: IncomingHttpHeaders }

/**
 * A stand-in for Laravel's address that forwards to the real one. The suite
 * then runs against live data while it watches what the Nuxt server sends,
 * and can make a chosen path fail the ways Laravel can.
 */
export interface UpstreamProxy {
  url: string
  /** Every request that reached this proxy for a path (without its query), oldest first. */
  seen: (path: string) => SeenRequest[]
  fail: (path: string, failure: Failure) => void
  reset: () => void
  close: () => Promise<void>
}

const ANSWERS: Partial<Record<Failure, { status: number, headers: Record<string, string>, body: string }>> = {
  'error-500': { status: 500, headers: { 'content-type': 'application/json' }, body: '{"message":"Server Error"}' },
  'html-500': { status: 500, headers: { 'content-type': 'text/html' }, body: '<html><body>Whoops</body></html>' },
  'throttled': { status: 429, headers: { 'content-type': 'application/json', 'retry-after': '17' }, body: '{"message":"Too Many Attempts."}' },
  'throttled-bare': { status: 429, headers: { 'content-type': 'application/json' }, body: '{"message":"Too Many Attempts."}' },
}

export async function startUpstreamProxy(target: string): Promise<UpstreamProxy> {
  const upstream = new URL(target)
  const send = upstream.protocol === 'https:' ? httpsRequest : httpRequest
  const log = new Map<string, SeenRequest[]>()
  const failures = new Map<string, Failure>()

  const server = createServer((req, res) => {
    const url = req.url ?? '/'
    const path = url.split('?')[0]!
    log.set(path, [...(log.get(path) ?? []), { url, headers: req.headers }])

    const failure = failures.get(path)
    const canned = failure === undefined ? undefined : ANSWERS[failure]
    if (canned !== undefined) {
      res.writeHead(canned.status, canned.headers).end(canned.body)
      return
    }
    if (failure === 'reset') {
      req.socket.destroy()
      return
    }
    if (failure === 'hang') {
      return // never answers: the Nuxt server's own timeout has to fire
    }

    const forwarded = send({
      protocol: upstream.protocol,
      hostname: upstream.hostname,
      port: upstream.port,
      method: req.method,
      path: url,
      headers: { ...req.headers, host: upstream.host },
    }, (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers)
      answer.pipe(res)
    })
    forwarded.on('error', () => res.writeHead(502).end())
    req.pipe(forwarded)
  })

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo

  return {
    url: `http://127.0.0.1:${port}`,
    seen: path => log.get(path) ?? [],
    fail: (path, failure) => {
      failures.set(path, failure)
    },
    reset: () => {
      failures.clear()
      log.clear()
    },
    close: () => new Promise((resolve) => {
      server.closeAllConnections()
      server.close(() => resolve())
    }),
  }
}
```

- [ ] **Step 2: Rewrite `test/e2e/api.test.ts` against the live Laravel** (the failing test)

```ts
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { $fetch, fetch, setup } from '@nuxt/test-utils/e2e'
import type { AmenityCategory, ListingPage, ListingResponse, LocationNode, MapResponse, PropertyType } from '../../shared/types/api'
import { startUpstreamProxy } from './upstream-proxy'

/*
 * The server routes against the live Laravel, seen through a proxy that
 * records what the Nuxt server sends and can make a path fail. Expected
 * values come from Laravel itself, never from seeded numbers.
 */
const LARAVEL = process.env.NUXT_API_BASE ?? 'http://drim-home.test'
const MEDIA_ORIGIN = new URL(process.env.NUXT_MEDIA_ORIGIN ?? 'https://drim-home.test').origin
const upstream = await startUpstreamProxy(LARAVEL)
// Read when the built server starts, so set before setup() spawns it.
process.env.NUXT_API_BASE = upstream.url
process.env.NUXT_API_TIMEOUT_MS = '1500'

/** What Laravel answers when asked directly. */
async function direct<T>(path: string): Promise<T> {
  const response = await globalThis.fetch(`${LARAVEL}/api/v1${path}`, { headers: { Accept: 'application/json' } })
  return await response.json() as T
}

const DEVICE = /__Host-drym_did=([0-9a-f-]{36})/

describe('server routes, on the live Laravel', async () => {
  await setup({ rootDir: fileURLToPath(new URL('../..', import.meta.url)), server: true })
  afterEach(() => upstream.reset())
  afterAll(() => upstream.close())

  it('renders the document in French', async () => {
    const html = await $fetch<string>('/')
    // Nuxt may emit a double space before the attribute, so match on whitespace.
    expect(html).toMatch(/<html\s+lang="fr"/)
  })

  it('serves the rent and the sale feed exactly as Laravel does', async () => {
    for (const type of ['rent', 'sale'] as const) {
      const page = await $fetch<ListingPage>('/api/listings', { query: { type, per_page: '24' } })
      const expected = await direct<ListingPage>(`/listings?per_page=24&type=${type}`)
      expect(page.meta.total).toBe(expected.meta.total)
      expect(page.data.map(listing => listing.id)).toEqual(expected.data.map(listing => listing.id))
      expect(page.data.every(listing => listing.type === type)).toBe(true)
    }
  })

  it('sends Laravel the canonical query, whatever order the page wrote it in', async () => {
    await $fetch('/api/listings', { query: { type: 'rent', per_page: '24', min_bedrooms: '2' } })
    expect(upstream.seen('/api/v1/listings').at(-1)!.url).toBe('/api/v1/listings?min_bedrooms=2&per_page=24&type=rent')
  })

  it('treats a malformed query as the default search rather than failing', async () => {
    const page = await $fetch<ListingPage>('/api/listings', { query: { type: 'foo', min_bedrooms: '-1', page: 'abc', amenity_ids: 'nope', per_page: '24' } })
    expect(page.meta.total).toBe((await direct<ListingPage>('/listings?per_page=24')).meta.total)
  })

  it('serves a listing, with its photos on Laravel\'s storage, the origin the CSP allows', async () => {
    const first = (await direct<ListingPage>('/listings?per_page=1&type=rent')).data[0]!
    const { data } = await $fetch<ListingResponse>(`/api/listings/${first.id}`)
    const urls = data.property.media.flatMap(media => Array.isArray(media.variants) ? [] : Object.values(media.variants))
    expect(data.id).toBe(first.id)
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.every(url => new URL(url).origin === MEDIA_ORIGIN)).toBe(true)
  })

  it('answers an unknown listing with Laravel\'s 404, and a malformed id without asking Laravel', async () => {
    expect((await fetch('/api/listings/00000000-0000-4000-8000-000000000000')).status).toBe(404)
    expect((await fetch('/api/listings/not-a-uuid')).status).toBe(404)
    expect(upstream.seen('/api/v1/listings/not-a-uuid')).toEqual([])
  })

  it('serves map pins and the reference data as Laravel does', async () => {
    const map = await $fetch<MapResponse>('/api/listings/map', { query: { type: 'rent' } })
    expect(map.data.length).toBe((await direct<MapResponse>('/listings/map?type=rent')).data.length)
    expect((await $fetch<{ data: LocationNode[] }>('/api/locations/tree')).data).toEqual((await direct<{ data: LocationNode[] }>('/locations/tree')).data)
    expect((await $fetch<{ data: PropertyType[] }>('/api/property-types')).data).toEqual((await direct<{ data: PropertyType[] }>('/property-types')).data)
    expect((await $fetch<{ data: AmenityCategory[] }>('/api/amenities')).data).toEqual((await direct<{ data: AmenityCategory[] }>('/amenities')).data)
  })

  it('keeps reference data for ten minutes instead of asking Laravel each time', async () => {
    await $fetch('/api/property-types')
    upstream.reset()
    await $fetch('/api/property-types')
    await $fetch('/api/property-types')
    expect(upstream.seen('/api/v1/property-types')).toEqual([])
  })

  it('gives a first-time visitor a device cookie, and forwards the visitor, not itself', async () => {
    const response = await fetch('/api/listings?type=rent&per_page=1', { headers: { 'user-agent': 'DrymTest/1.0', 'accept-language': 'fr-CM' } })
    const cookie = response.headers.get('set-cookie') ?? ''
    const id = DEVICE.exec(cookie)?.[1]
    for (const attribute of ['Max-Age=31536000', 'Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax']) {
      expect(cookie).toContain(attribute)
    }
    expect(cookie).not.toMatch(/domain=/i)
    const sent = upstream.seen('/api/v1/listings').at(-1)!.headers
    expect(sent['x-device-id']).toBe(id)
    expect(sent['user-agent']).toBe('DrymTest/1.0')
    expect(sent['accept-language']).toBe('fr-CM')
    expect(sent['x-forwarded-for']).toMatch(/^(127\.0\.0\.1|::1)$/)
  })

  it('keeps the device id a visitor already has', async () => {
    const id = crypto.randomUUID()
    const response = await fetch('/api/listings?type=rent&per_page=1', { headers: { cookie: `__Host-drym_did=${id}` } })
    expect(response.headers.get('set-cookie')).toBeNull()
    expect(upstream.seen('/api/v1/listings').at(-1)!.headers['x-device-id']).toBe(id)
  })

  it('replaces a device id it did not issue', async () => {
    const response = await fetch('/api/listings?type=rent&per_page=1', { headers: { cookie: '__Host-drym_did=forged-value' } })
    const issued = DEVICE.exec(response.headers.get('set-cookie') ?? '')?.[1]
    expect(issued).toMatch(/^[0-9a-f-]{36}$/)
    expect(upstream.seen('/api/v1/listings').at(-1)!.headers['x-device-id']).toBe(issued)
  })

  it('never believes a visitor header a visitor sends', async () => {
    await fetch('/api/listings?type=rent&per_page=1', {
      headers: {
        'x-drym-visitor': JSON.stringify({ ip: '198.51.100.66', deviceId: crypto.randomUUID(), userAgent: 'x', acceptLanguage: 'x' }),
        'x-drym-visitor-key': crypto.randomUUID(),
      },
    })
    expect(upstream.seen('/api/v1/listings').at(-1)!.headers['x-forwarded-for']).not.toBe('198.51.100.66')
  })

  it('carries the visitor into the calls of a page rendered on the server (#28 item 7)', async () => {
    const response = await fetch('/recherche?type=rent')
    const issued = DEVICE.exec(response.headers.get('set-cookie') ?? '')?.[1]
    const sent = upstream.seen('/api/v1/listings').at(-1)!.headers
    expect(issued).toBeDefined()
    expect(sent['x-device-id']).toBe(issued)
    expect(sent['x-forwarded-for']).toMatch(/^(127\.0\.0\.1|::1)$/)
  })

  it('answers 502 when Laravel fails, whatever its error page looks like', async () => {
    for (const failure of ['error-500', 'html-500'] as const) {
      upstream.fail('/api/v1/listings', failure)
      expect((await fetch('/api/listings?type=rent')).status).toBe(502)
    }
  })

  it('answers 503 when Laravel cannot be reached, and 504 when it is too slow', async () => {
    upstream.fail('/api/v1/listings', 'reset')
    expect((await fetch('/api/listings?type=rent')).status).toBe(503)
    upstream.fail('/api/v1/listings', 'hang')
    expect((await fetch('/api/listings?type=rent')).status).toBe(504)
  })

  it('passes a rate limit through with Laravel\'s Retry-After', async () => {
    upstream.fail('/api/v1/listings', 'throttled')
    const response = await fetch('/api/listings?type=rent')
    expect(response.status).toBe(429)
    expect(response.headers.get('retry-after')).toBe('17')
    expect((await response.json()).data).toEqual({ message: 'Too Many Attempts.', retry_after: '17' })
  })
})
```

- [ ] **Step 3: Run it to make sure it fails**

Run: `npm run test:api`
Expected: FAIL. The routes still read fixtures, the proxy sees no request, and no device cookie is set. That failure also proves the middleware has no effect without `laravel()`.

- [ ] **Step 4: Write `server/utils/laravel.ts`**

```ts
import type { H3Event } from 'h3'
import type { UpstreamOutcome } from './upstream'
import type { Visitor } from './visitor'

/**
 * The only way the Nuxt server reaches Laravel (spec §1).
 *
 * Every call forwards the visitor, never this server. Laravel keys its rate
 * limits and the guest country fence on these headers, and believes them
 * because this server is one of its TRUSTED_PROXIES. A failure comes back as
 * the gateway error spec §3 sets out, and is logged in one line.
 *
 * @param path  Laravel's path under /api/v1, such as `/listings`
 * @param query a canonical query string (`toApiQuery()`), without its `?`
 */
export async function laravel<T>(event: H3Event, path: string, query = ''): Promise<T> {
  const { apiBase, apiTimeoutMs } = useRuntimeConfig(event)
  const started = performance.now()
  try {
    return await $fetch<T>(`${apiBase}/api/v1${path}${query === '' ? '' : `?${query}`}`, {
      timeout: Number(apiTimeoutMs),
      retry: 0,
      headers: forwardedHeaders(event.context.visitor),
    })
  } catch (error) {
    const outcome = outcomeOf(error)
    if (isUpstreamFailure(outcome)) {
      console.error(upstreamLogLine('GET', path, outcome, performance.now() - started))
    }
    if (outcome.kind === 'response' && outcome.status === 429 && outcome.retryAfter !== null) {
      setResponseHeader(event, 'Retry-After', outcome.retryAfter)
    }
    throw upstreamError(outcome)
  }
}

function forwardedHeaders(visitor: Visitor): Record<string, string> {
  const headers: Record<string, string> = { 'Accept': 'application/json', 'X-Device-Id': visitor.deviceId }
  if (visitor.ip !== '') {
    headers['X-Forwarded-For'] = visitor.ip
  }
  if (visitor.userAgent !== '') {
    headers['User-Agent'] = visitor.userAgent
  }
  if (visitor.acceptLanguage !== '') {
    headers['Accept-Language'] = visitor.acceptLanguage
  }
  return headers
}

/**
 * What came back, read off ofetch's error. A response means Laravel answered.
 * Otherwise the cause tells the timeout (ofetch aborts with an error named
 * TimeoutError) from a Laravel that could not be reached at all.
 */
function outcomeOf(error: unknown): UpstreamOutcome {
  const { response, data, cause } = (error ?? {}) as { response?: Response, data?: unknown, cause?: unknown }
  if (response instanceof Response) {
    return { kind: 'response', status: response.status, body: data, retryAfter: response.headers.get('retry-after') }
  }
  return (cause as { name?: unknown } | undefined)?.name === 'TimeoutError' ? { kind: 'timeout' } : { kind: 'unreachable' }
}
```

- [ ] **Step 5: Switch the six routes**

`server/api/listings/index.get.ts`:

```ts
import type { ListingPage } from '#shared/types/api'

export default defineEventHandler(event =>
  laravel<ListingPage>(event, '/listings', toApiQuery(parseSearchQuery(getQuery(event)))))
```

`server/api/listings/map.get.ts`:

```ts
import type { MapResponse } from '#shared/types/api'

export default defineEventHandler(event =>
  laravel<MapResponse>(event, '/listings/map', toApiQuery(toMapQuery(parseSearchQuery(getQuery(event))))))
```

`server/api/listings/[id].get.ts`:

```ts
import type { ListingResponse } from '#shared/types/api'

export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id')
  if (!isUuid(id)) {
    throw createError({ statusCode: 404, statusMessage: 'Listing not found' })
  }
  return laravel<ListingResponse>(event, `/listings/${id}`)
})
```

`server/api/locations/tree.get.ts`:

```ts
import type { DataEnvelope, LocationNode } from '#shared/types/api'

/** Every page needs it and it rarely changes: kept here for 10 minutes and refreshed in the background (spec §1). */
export default defineCachedEventHandler(
  event => laravel<DataEnvelope<LocationNode[]>>(event, '/locations/tree'),
  { name: 'locations-tree', maxAge: 600, swr: true },
)
```

`server/api/property-types.get.ts`:

```ts
import type { DataEnvelope, PropertyType } from '#shared/types/api'

/** Every page needs it and it rarely changes: kept here for 10 minutes and refreshed in the background (spec §1). */
export default defineCachedEventHandler(
  event => laravel<DataEnvelope<PropertyType[]>>(event, '/property-types'),
  { name: 'property-types', maxAge: 600, swr: true },
)
```

`server/api/amenities.get.ts`:

```ts
import type { AmenityCategory, DataEnvelope } from '#shared/types/api'

/** Every page needs it and it rarely changes: kept here for 10 minutes and refreshed in the background (spec §1). */
export default defineCachedEventHandler(
  event => laravel<DataEnvelope<AmenityCategory[]>>(event, '/amenities'),
  { name: 'amenities', maxAge: 600, swr: true },
)
```

- [ ] **Step 6: Runtime config and the CSP's image origin**

In `nuxt.config.ts`, add after `const mapOrigin = …`:

```ts
/**
 * Where listing photos load from: Laravel's public storage, straight from the
 * browser rather than through this server (spec §1). Read at build time,
 * because the CSP must list it, with the same caveat as the map origin
 * (drim-home-fo#33). It must be the origin of the backend's APP_URL.
 */
const mediaOrigin = new URL(process.env.NUXT_MEDIA_ORIGIN ?? 'https://drim-home.test').origin
```

Replace `runtimeConfig: { public: { mapStyleUrl } },` with:

```ts
  runtimeConfig: {
    // Server only. NUXT_API_BASE, NUXT_API_TIMEOUT_MS and NUXT_TRUST_PROXY override them when the server starts.
    apiBase: 'http://drim-home.test',
    apiTimeoutMs: 8000,
    // Believe X-Forwarded-For only behind a reverse proxy we run (production's nginx).
    trustProxy: false,
    public: { mapStyleUrl },
  },
```

In the CSP, replace the `img-src` line and its comment with:

```ts
        // The map's sprite and tiles are fetched, not loaded as <img>: no map origin here.
        // Listing photos come from Laravel's public storage (spec §1).
        'img-src': ["'self'", 'data:', 'blob:', mediaOrigin],
```

`http://drim-home.test` is the local API base because Node does not trust Laragon's local certificate authority, and plain HTTP avoids that. The browser trusts that authority through the Windows store, so the photos can come from `https://drim-home.test`, the backend's `APP_URL`.

- [ ] **Step 6b: Make the search page forward the visitor when it renders on the server** (#28 item 7)

`useFetch()` already uses `useRequestFetch()` on the server for local paths, so the home page, the listing page and the reference data forward the visitor's headers. The search page's `$fetch` calls inside `useAsyncData` do not.

In `app/pages/recherche.vue`:
1. After `const query = computed(…)`, add:

```ts
/** On the server, this forwards the visitor's cookie and identity into our own /api calls (#28 item 7). */
const requestFetch = useRequestFetch();
```

2. In `countOf()` and in the `useAsyncData` handler, replace both `await $fetch<ListingPage>("/api/listings", {` with `await requestFetch<ListingPage>("/api/listings", {`.

- [ ] **Step 7: Run the e2e suite**

Run: `npm run test:api`
Expected: all pass.

If the photo test fails on the origin, the backend's `APP_URL` differs from `NUXT_MEDIA_ORIGIN`. Make them agree; do not loosen the assertion.

- [ ] **Step 8: Prove the e2e tests discriminate** (restore each change after watching it fail)

| Mutation | Test that must FAIL |
|---|---|
| In the middleware, comment out `passOn(headers, visitor)` | `carries the visitor into the calls of a page rendered on the server` |
| In the middleware, drop `delete headers[VISITOR_KEY_HEADER]` and make `inheritedVisitor()` skip the key check | `never believes a visitor header a visitor sends` |
| Remove `timeout:` from `laravel()` | `…504 when it is too slow` (times out after 60 s instead) |
| Replace `defineCachedEventHandler(…)` with `defineEventHandler(…)` in `property-types.get.ts` | `keeps reference data for ten minutes…` |
| Drop `setCookie(…)` | `gives a first-time visitor a device cookie…` |
| Put `$fetch` back in the `useAsyncData` handler of `recherche.vue` | `carries the visitor into the calls of a page rendered on the server` |

- [ ] **Step 9: Retire the "outside the demo" tests, and allow the media origin in the CSP test**

The state they exercised no longer exists: every combination now has results and every pin has a listing (spec §5). Delete these tests by name:
- `test/browser/search.spec.ts`:
  - `a client-side move into an uncaptured combination shows the notice`
  - `an uncaptured combination says so instead of failing`
  - `on an uncaptured search the map stays silent: the list already explains`
- `test/browser/listing.spec.ts`: `a listing outside the demo says so` and `a listing outside the demo says so when reached from the client`. Also delete the now-unused `NOT_CAPTURED` constant and `uncapturedPinId` from the file's import.
- `test/browser/gates.spec.ts`: the `'outside-demo'` screen entry, and `uncapturedPinId` from its import.
- `test/browser/support.ts`: the `uncapturedPinId` export.

Add their replacements:

In `test/browser/search.spec.ts`:

```ts
test('a combination the fixtures never held now answers, with the empty state when it is empty', async ({ page }) => {
  const response = await page.goto('/recherche?type=rent&min_bedrooms=7')
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'Aucun logement ne correspond' })).toBeVisible()
})
```

In `test/browser/listing.spec.ts`, importing `pinOnlyId` from `./support`:

```ts
test('a listing reached only from the map opens', async ({ page }) => {
  const response = await page.goto(`/annonce/${pinOnlyId}`)
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})
```

In `test/browser/security.spec.ts`, replace the `img-src` assertion with:

```ts
    expect(csp, path).toContain(`img-src 'self' data: blob: ${MEDIA_ORIGIN}`)
```

Add to `test/browser/support.ts`, after `MAP_ORIGIN`:

```ts
/** Where listing photos load from: the same build-time origin as `nuxt.config.ts`. */
export const MEDIA_ORIGIN = new URL(process.env.NUXT_MEDIA_ORIGIN ?? 'https://drim-home.test').origin
```

Then import `MEDIA_ORIGIN` in `security.spec.ts`.

- [ ] **Step 10: Run every suite**

```bash
npm run typecheck && npm run test:unit && npm run test:nuxt && npm run test:api
npm run build && npm run test:browser
```

Expected: all green.

The browser specs still read the fixture files for their expectations. Those were captured from the same deterministic seed, so counts like "4 285 logements" hold. If one differs, the local database was not seeded with `demo:seed` at its default 5,000: reseed (Task C0, Step 1) rather than editing a count. Task C6 moves the expectations to a live snapshot.

- [ ] **Step 11: Commit**

```bash
git add server nuxt.config.ts app/pages/recherche.vue test
git commit -m "feat(server): the six routes on the live Laravel, through laravel()

Each call forwards the visitor (IP, device id, User-Agent, Accept-Language);
reference data is cached here for 10 minutes; listing photos load from
Laravel's storage, which the CSP now allows. The e2e suite watches Laravel
through a recording proxy that can also make it fail.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task C4: Statuses a crawler can trust, and the out-of-range page

Covers drim-home-fo#28, items 1 and 3. Item 7 was done in Task C3.

**Files:**
- Create: `app/utils/upstream-failure.ts`
- Modify: `app/pages/recherche.vue` (script and failure block)
- Test: `test/unit/upstream-failure.test.ts`, and new cases in `test/e2e/api.test.ts`

**Interfaces:**
- Consumes: the `/api` error body `{ statusCode, data: UpstreamErrorData }` (Task C1).
- Produces: `upstreamFailure(error: unknown): { status: number, retryAfter: number | null } | null`.

- [ ] **Step 1: Write the failing tests**

Create `test/unit/upstream-failure.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { upstreamFailure } from '../../app/utils/upstream-failure'

/** A fetch error as useFetch and useAsyncData hold it: the route's own error body is `data`. */
const failed = (statusCode: number, data?: Record<string, unknown>) => ({ statusCode, data: { statusCode, data } })

describe('upstreamFailure', () => {
  it('reads the status, and a rate limit\'s wait in seconds', () => {
    expect(upstreamFailure(failed(429, { retry_after: '17' }))).toEqual({ status: 429, retryAfter: 17 })
    expect(upstreamFailure(failed(503))).toEqual({ status: 503, retryAfter: null })
  })

  it('ignores a wait that is not a positive whole number', () => {
    for (const retryAfter of ['0', '-3', '1.5', 'soon', '']) {
      expect(upstreamFailure(failed(429, { retry_after: retryAfter }))?.retryAfter, retryAfter).toBeNull()
    }
  })

  it('is null when there is no failure to read', () => {
    expect(upstreamFailure(null)).toBeNull()
    expect(upstreamFailure(undefined)).toBeNull()
    expect(upstreamFailure({ message: 'no status' })).toBeNull()
  })
})
```

Add these cases to the `describe` block of `test/e2e/api.test.ts`:

```ts
  it('answers a failed search page 503 with Retry-After: 30, so crawlers never index it (#28 item 1)', async () => {
    upstream.fail('/api/v1/listings', 'error-500')
    const response = await fetch('/recherche?type=rent')
    expect(response.status).toBe(503)
    expect(response.headers.get('retry-after')).toBe('30')
    expect(await response.text()).toContain('Les annonces n’ont pas pu être chargées.')
  })

  it('answers a throttled search page 429 with Laravel\'s Retry-After, and says when to retry', async () => {
    upstream.fail('/api/v1/listings', 'throttled')
    const response = await fetch('/recherche?type=rent')
    expect(response.status).toBe(429)
    expect(response.headers.get('retry-after')).toBe('17')
    expect(await response.text()).toContain('Réessayez dans 17 secondes.')
  })

  it('waits 60 seconds when a rate limit names no Retry-After', async () => {
    upstream.fail('/api/v1/listings', 'throttled-bare')
    const response = await fetch('/recherche?type=rent')
    expect(response.status).toBe(429)
    expect(response.headers.get('retry-after')).toBe('60')
  })

  it('sends a page past the last one to the last page (#28 item 3)', async () => {
    const last = (await direct<ListingPage>('/listings?per_page=24&type=rent')).meta.last_page
    const response = await fetch('/recherche?type=rent&page=9999', { redirect: 'manual' })
    const location = new URL(response.headers.get('location') ?? '', 'http://localhost')
    expect(response.status).toBe(302)
    expect(location.pathname).toBe('/recherche')
    expect(location.searchParams.get('page')).toBe(String(last))
    expect(location.searchParams.get('type')).toBe('rent')
  })
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm run test:unit -- test/unit/upstream-failure.test.ts`
Expected: FAIL, because the module does not exist.

Run: `npm run test:api`
Expected: the four new cases FAIL (the page answers 200, and gives no redirect).

- [ ] **Step 3: Write `app/utils/upstream-failure.ts`**

```ts
/** A failed call to our own /api routes, as a page needs it: the status, and for a 429 how long to wait. */
export interface UpstreamFailure {
  status: number
  /** Seconds, from Laravel's Retry-After; null when it named none. */
  retryAfter: number | null
}

/**
 * Reads the error that useFetch and useAsyncData hold. The route's own error
 * body (h3's `{ statusCode, data }`) is the fetch error's `data`, so Laravel's
 * fields sit at `error.data.data`.
 */
export function upstreamFailure(error: unknown): UpstreamFailure | null {
  if (typeof error !== 'object' || error === null) {
    return null
  }
  const { statusCode, data } = error as { statusCode?: unknown, data?: { data?: { retry_after?: unknown } } | null }
  if (typeof statusCode !== 'number') {
    return null
  }
  const raw = data?.data?.retry_after
  const seconds = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : Number.NaN
  return { status: statusCode, retryAfter: Number.isInteger(seconds) && seconds > 0 ? seconds : null }
}
```

- [ ] **Step 4: Give the search page its statuses and its redirect**

In `app/pages/recherche.vue`, `<script setup>`:

1. After the `useAsyncData` block (after `} = await useAsyncData<SearchResult>(…);`), add:

```ts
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
```

2. In the template, replace the failure block:

```vue
        <div v-else-if="error" class="search-failure" role="alert">
          <p>Les annonces n’ont pas pu être chargées.</p>
          <BaseButton @click="() => refresh()">Réessayer</BaseButton>
        </div>
```

with:

```vue
        <div v-else-if="error" class="search-failure" role="alert">
          <p v-if="failure?.status === 429">
            Trop de recherches en peu de temps. Réessayez dans {{ failure.retryAfter ?? 60 }} secondes.
          </p>
          <p v-else>Les annonces n’ont pas pu être chargées.</p>
          <BaseButton @click="() => refresh()">Réessayer</BaseButton>
        </div>
```

`FixtureNotice` stays above it until Task C7.

- [ ] **Step 5: Run the tests**

Run: `npm run test:unit && npm run test:api && npm run typecheck`
Expected: all pass.

Run: `npm run build && npm run test:browser`
Expected: green. `a failed search says so and can be retried` still passes: the copy is unchanged for a 500.

- [ ] **Step 6: Prove the tests discriminate** (restore each change after watching it fail)

| Mutation | Test that must FAIL |
|---|---|
| Remove the `setResponseStatus(…)` line | `answers a failed search page 503…` |
| Use `?? 30` for the throttled case | `waits 60 seconds when a rate limit names no Retry-After` |
| Delete the top-level `navigateTo(…)` | `sends a page past the last one to the last page` |
| Accept `'1.5'` in `upstreamFailure()` (use `Number(raw)` alone) | `ignores a wait that is not a positive whole number` |

- [ ] **Step 7: Commit**

```bash
git add app/utils/upstream-failure.ts app/pages/recherche.vue test/unit/upstream-failure.test.ts test/e2e/api.test.ts
git commit -m "feat(search): 503/429 with Retry-After when rendered on the server; past-the-end pages redirect

Refs drim-home-fo#28 (items 1, 3).

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task C5: A bounded empty state that keeps the sort

Covers drim-home-fo#28, items 2 and 4.

**Files:**
- Modify: `shared/utils/search-query.ts` (`relaxationsOf()`, new `looserSearch()`)
- Modify: `shared/utils/labels.ts` (the `amenity` label)
- Modify: `app/pages/recherche.vue` (`alternativesTo()`)
- Test: `test/unit/search-query.test.ts`, `test/unit/labels.test.ts`, `test/browser/search.spec.ts`

**Interfaces:**
- Produces: `looserSearch(relaxation: Relaxation, asked: SearchQuery): SearchQuery`.
- `Relaxation.amenityId` is now set only when exactly one amenity was asked for.

- [ ] **Step 1: Write the failing tests**

Append to the relaxation `describe` in `test/unit/search-query.test.ts`. Add `looserSearch` to the import; `A`, `B` and `C` are the file's UUID constants:

```ts
  it('relaxes all the amenities as one, so the empty state counts at most five relaxations (#28 item 2)', () => {
    const asked = parseSearchQuery({
      type: 'rent', location_id: A, property_type_id: B, min_bedrooms: '2', max_bedrooms: '2', is_furnished: '1', max_price: '60000',
      amenity_ids: [C, '2b1e0f0e-5d9d-4b6a-9b8a-0c7d0a1b2c3d', '6f4c8a2e-1b3d-4e5f-8a9b-0c1d2e3f4a5b', '9a8b7c6d-5e4f-4a3b-9c2d-1e0f2a3b4c5d'],
    })
    const relaxations = relaxationsOf(asked)
    expect(relaxations.map(relaxation => relaxation.kind)).toEqual(['property_type', 'bedrooms', 'furnished', 'price', 'amenity'])
    expect(relaxations.at(-1)!.query.amenity_ids).toBeUndefined()
    expect(relaxations.at(-1)!.amenityId).toBeUndefined()
  })

  it('names the amenity when only one was asked for', () => {
    const relaxation = relaxationsOf(parseSearchQuery({ type: 'rent', amenity_ids: [C] })).at(-1)!
    expect(relaxation.kind).toBe('amenity')
    expect(relaxation.amenityId).toBe(C)
  })

  it('links a looser search with the sort the visitor chose, as a page URL (#28 item 4)', () => {
    const asked = parseSearchQuery({ type: 'rent', max_price: '60000', sort_by: 'price', sort_direction: 'asc' })
    const looser = looserSearch(relaxationsOf(asked)[0]!, asked)
    expect(looser).toEqual({ type: 'rent', max_price: 90000, sort_by: 'price', sort_direction: 'asc' })
  })
```

In `test/unit/labels.test.ts`, add:

```ts
  it('names several relaxed amenities as one choice', () => {
    const asked: SearchQuery = { type: 'rent', amenity_ids: ['a', 'b'] }
    expect(relaxationLabel(relaxationsOf(asked).at(-1)!, asked, names)).toBe('Sans les équipements choisis')
  })
```

In `test/browser/search.spec.ts`, add:

```ts
test('the empty state\'s looser searches keep the chosen sort', async ({ page }) => {
  await page.goto(searchPath({ ...EMPTY_SEARCH, sort_by: 'price', sort_direction: 'asc' }))
  const looser = page.getByRole('link', { name: /^Jusqu’à 90\s000 FCFA/ })
  await expect(looser).toHaveAttribute('href', /sort_by=price/)
  await expect(looser).toHaveAttribute('href', /sort_direction=asc/)
  await expect(looser).not.toHaveAttribute('href', /per_page=/)
})
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `npm run test:unit -- test/unit/search-query.test.ts test/unit/labels.test.ts`
Expected: FAIL. There are four amenity relaxations instead of one, and `looserSearch` is not defined.

- [ ] **Step 3: One amenity relaxation, and `looserSearch()`**

In `shared/utils/search-query.ts`, in `relaxationsOf()`, replace:

```ts
  for (const id of query.amenity_ids ?? []) {
    out.push({ kind: 'amenity', amenityId: id, query: compactQuery({ ...base, amenity_ids: query.amenity_ids?.filter(other => other !== id) }) })
  }
```

with:

```ts
  // All the amenities as one relaxation, never one per amenity: the empty
  // state counts each relaxation, and a hand-written URL can carry any number
  // of amenities (#28 item 2). That caps the counts at five relaxations plus
  // three neighbourhoods.
  const amenities = query.amenity_ids ?? []
  if (amenities.length > 0) {
    out.push({ kind: 'amenity', amenityId: amenities.length === 1 ? amenities[0] : undefined, query: compactQuery({ ...base, amenity_ids: undefined }) })
  }
```

After `relaxationsOf()`, add:

```ts
/**
 * Where a looser-search link goes: the relaxed search as a page URL, with the
 * visitor's sort kept and the counting page size dropped (#28 item 4).
 */
export function looserSearch(relaxation: Relaxation, asked: SearchQuery): SearchQuery {
  return compactQuery({ ...relaxation.query, per_page: undefined, sort_by: asked.sort_by, sort_direction: asked.sort_direction })
}
```

In `shared/utils/labels.ts`, replace the `amenity` case:

```ts
    case 'amenity':
      return relaxation.amenityId === undefined
        ? 'Sans les équipements choisis'
        : `Sans ${quoted(names.amenities.get(relaxation.amenityId) ?? 'cet équipement')}`
```

In `app/pages/recherche.vue`, `alternativesTo()`, change the relaxation's `to:` to:

```ts
          to: { query: toRouteQuery(looserSearch(relaxation, asked)) },
```

- [ ] **Step 4: Run every suite**

Run: `npm run test:unit && npm run typecheck && npm run build && npm run test:browser`
Expected: all green, including the new browser test.

- [ ] **Step 5: Prove the tests discriminate** (restore each change after watching it fail)

| Mutation | Test that must FAIL |
|---|---|
| Restore the per-amenity loop | `relaxes all the amenities as one…` |
| Drop `sort_by`/`sort_direction` from `looserSearch()` | the unit test and `the empty state's looser searches keep the chosen sort` |
| Keep `per_page` in `looserSearch()` | `the empty state's looser searches…` (`per_page=` in the link) |

- [ ] **Step 6: Commit**

```bash
git add shared app/pages/recherche.vue test/unit test/browser/search.spec.ts
git commit -m "fix(search): one amenity relaxation bounds the empty state's counts; looser links keep the sort

Refs drim-home-fo#28 (items 2, 4).

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task C6: The browser tests read a live snapshot, not the fixtures

**Files:**
- Create: `test/browser/searches.ts` (the searches the specs count)
- Create: `test/browser/snapshot.ts` (the snapshot's shape and file)
- Create: `test/browser/global-setup.ts`
- Modify: `playwright.config.ts` (`globalSetup`) and `.gitignore`
- Rewrite: `test/browser/support.ts` (the data half)
- Modify: `test/browser/search.spec.ts`, `listing.spec.ts`, `home.spec.ts` and `gates.spec.ts` (counts from the snapshot)

**Interfaces:**
- Produces:
  - `snapshot: ApiSnapshot`;
  - `totalOf(query: SearchQuery): number`;
  - `rentCount(total): RegExp` and `saleCount(total): RegExp` (heading patterns);
  - `digits(n): string`, a pattern fragment with `\s` between groups of three;
  - `firstRentListing`, `firstRentListingOnPage2`, `firstSaleListing`, `amenityId`, `pinOnlyId`, `EMPTY_SEARCH`, `locationId()`, `typeId()` and `detailOf()`, whose names are unchanged;
  - `threePhotoSaleId` and `unscoredId`, which are new.

Global setup runs before every spec, so a failing precondition fails the whole run with a sentence saying which seed property broke.

- [ ] **Step 1: The searches the specs count**

Create `test/browser/searches.ts`:

```ts
import type { SearchQuery } from '../../shared/utils/search-query'

/** What a search needs from the reference data: ids by name, and some amenity ids. */
export interface Reference {
  locationId: (name: string) => string
  typeId: (name: string) => string
  amenityIds: string[]
}

/** No furnished two-bedroom rental in Bonapriso under 60 000: the empty state the specs open. */
export const emptySearch = (ref: Reference): SearchQuery => ({
  type: 'rent', location_id: ref.locationId('Bonapriso'), min_bedrooms: 2, max_bedrooms: 2, is_furnished: true, max_price: 60000,
})

/** The empty search with four amenities: its empty state must still make at most 8 counts. */
export const emptySearchWithAmenities = (ref: Reference): SearchQuery => ({ ...emptySearch(ref), amenity_ids: ref.amenityIds.slice(0, 4) })

/** Every search a spec states a count for. The global setup asks Laravel for each total. */
export function countedSearches(ref: Reference): SearchQuery[] {
  const empty = emptySearch(ref)
  const makepe = ref.locationId('Makepe')
  return [
    { type: 'rent' },
    { type: 'sale' },
    { type: 'rent', location_id: makepe },
    { type: 'rent', location_id: makepe, property_type_id: ref.typeId('Apartment'), min_bedrooms: 1, max_bedrooms: 1 },
    empty,
    emptySearchWithAmenities(ref),
    { ...empty, max_price: 90000 },
    { ...empty, location_id: ref.locationId('Bonanjo') },
    { ...empty, location_id: ref.locationId('Akwa') },
    { ...empty, location_id: ref.locationId('New Bell') },
  ]
}
```

- [ ] **Step 2: The snapshot's shape**

Create `test/browser/snapshot.ts`:

```ts
import type { AmenityCategory, Listing, LocationNode, MapResponse, PropertyType } from '../../shared/types/api'

/** Written by global-setup.ts before every run, from the Laravel the build talks to. Git-ignored. */
export const SNAPSHOT_FILE = new URL('./.api-snapshot.json', import.meta.url)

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
  rentLastPage: number
  /** A sale listing with exactly three photos. */
  threePhotoSaleId: string
  /** A listing whose agent has no trust score. */
  unscoredId: string
}
```

- [ ] **Step 3: The global setup**

Create `test/browser/global-setup.ts`:

```ts
import { writeFileSync } from 'node:fs'
import type { AmenityCategory, Listing, ListingPage, ListingResponse, LocationNode, MapResponse, PropertyType } from '../../shared/types/api'
import { countQuery, neighbourhoods, toApiQuery } from '../../shared/utils/search-query'
import { countedSearches, emptySearch, emptySearchWithAmenities, type Reference } from './searches'
import { SNAPSHOT_FILE, type ApiSnapshot } from './snapshot'

/**
 * Asks Laravel, once per run, for everything the specs assert: the reference
 * data, the first feed pages, the totals of the searches they count, and the
 * listings their special cases need (spec §6). The specs then compare the
 * pages with what the API says, and a change to the demo seed no longer
 * breaks tests that are not wrong.
 *
 * The preconditions below state what the specs rely on in the seed. One that
 * fails names the seed property that changed, before any spec runs.
 */
const LARAVEL = process.env.NUXT_API_BASE ?? 'http://drim-home.test'

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`${LARAVEL}/api/v1${path}`, { headers: { Accept: 'application/json' } })
  if (!response.ok) {
    throw new Error(`Snapshot: GET ${path} answered ${response.status}. Is Laravel up at ${LARAVEL}, seeded with demo:seed?`)
  }
  return await response.json() as T
}

function ensure(condition: boolean, what: string): void {
  if (!condition) {
    throw new Error(`Snapshot precondition failed: ${what}. The specs rely on it; check the demo seed.`)
  }
}

export default async function globalSetup(): Promise<void> {
  const [tree, propertyTypes, amenities] = await Promise.all([
    get<{ data: LocationNode[] }>('/locations/tree').then(body => body.data),
    get<{ data: PropertyType[] }>('/property-types').then(body => body.data),
    get<{ data: AmenityCategory[] }>('/amenities').then(body => body.data),
  ])
  const byName = (name: string, id: string | undefined): string => {
    if (id === undefined) {
      throw new Error(`Snapshot: no ${name} in the reference data`)
    }
    return id
  }
  const ref: Reference = {
    locationId: name => byName(name, neighbourhoods(tree).find(node => node.name === name)?.id),
    typeId: name => byName(name, propertyTypes.find(type => type.name === name)?.id),
    amenityIds: amenities.flatMap(category => category.amenities.map(amenity => amenity.id)),
  }

  const [rentP1, rentP2, saleP1, rentPins] = await Promise.all([
    get<ListingPage>('/listings?per_page=24&type=rent'),
    get<ListingPage>('/listings?page=2&per_page=24&type=rent'),
    get<ListingPage>('/listings?per_page=24&type=sale').then(page => page.data),
    get<MapResponse>('/listings/map?type=rent').then(body => body.data),
  ])

  const totals: Record<string, number> = {}
  for (const search of countedSearches(ref)) {
    const key = toApiQuery(countQuery(search))
    totals[key] = (await get<ListingPage>(`/listings?${key}`)).meta.total
  }
  const total = (search: Parameters<typeof countQuery>[0]): number => totals[toApiQuery(countQuery(search))]!
  const empty = emptySearch(ref)

  ensure(rentP1.data.length === 24 && rentP2.data.length > 0, 'at least two pages of rentals')
  ensure(total(empty) === 0, 'no furnished two-bedroom rental in Bonapriso under 60 000')
  ensure(total(emptySearchWithAmenities(ref)) === 0, 'that search with four amenities is empty too')
  ensure(total({ ...empty, max_price: 90000 }) > 0, 'that search widened to 90 000 has results')
  ensure(total({ ...empty, location_id: ref.locationId('Bonanjo') }) > 0, 'that search in Bonanjo has results')
  ensure(total({ ...empty, location_id: ref.locationId('Akwa') }) > 0, 'that search in Akwa has results')
  ensure(total({ ...empty, location_id: ref.locationId('New Bell') }) === 0, 'that search in New Bell has none')

  const detail = async (id: string): Promise<Listing> => (await get<ListingResponse>(`/listings/${id}`)).data
  const details: Record<string, Listing> = {}
  for (const listing of [rentP1.data[0]!, saleP1[0]!]) {
    details[listing.id] = await detail(listing.id)
  }
  ensure(Number(details[rentP1.data[0]!.id]!.visit_fee ?? 0) > 0, 'the first rental has a visit fee')
  ensure(details[rentP1.data[0]!.id]!.property.media.filter(media => media.type === 'image').length > 3, 'the first rental has more than three photos')

  let threePhotoSaleId: string | undefined
  for (const listing of saleP1) {
    const full = details[listing.id] ?? await detail(listing.id)
    if (full.property.media.filter(media => media.type === 'image').length === 3) {
      details[listing.id] = full
      threePhotoSaleId = listing.id
      break
    }
  }
  ensure(threePhotoSaleId !== undefined, 'a sale on the first page has exactly three photos')

  const unscoredId = [...rentP1.data, ...rentP2.data, ...saleP1].find(listing => listing.user.trust === null)?.id
  ensure(unscoredId !== undefined, 'a listing on the first feed pages has an agent with no trust score')

  const snapshot: ApiSnapshot = {
    tree, propertyTypes, amenities,
    feeds: { rentP1: rentP1.data, rentP2: rentP2.data, saleP1 },
    rentPins, details, totals,
    rentLastPage: rentP1.meta.last_page,
    threePhotoSaleId: threePhotoSaleId!,
    unscoredId: unscoredId!,
  }
  writeFileSync(SNAPSHOT_FILE, JSON.stringify(snapshot))
}
```

If `MediaResource`'s `type` field differs (`'image'` is what `support.ts` already filters on), keep the existing spelling.

- [ ] **Step 4: Wire it in**

In `playwright.config.ts`, add `globalSetup: './test/browser/global-setup.ts',` after `testDir: 'test/browser',`. Add to `.gitignore`:

```
# Written by test/browser/global-setup.ts from the live Laravel
test/browser/.api-snapshot.json
```

- [ ] **Step 5: Rewrite the data half of `support.ts`**

At the top of `test/browser/support.ts`, replace everything from `import { existsSync, readFileSync } from 'node:fs'` through the `pinOnlyId` block with:

```ts
import { readFileSync } from 'node:fs'
import { expect, test as base, type Page } from '@playwright/test'
import type { Listing } from '../../shared/types/api'
import { countQuery, toApiQuery, toRouteQuery, type SearchQuery } from '../../shared/utils/search-query'
import { emptySearch, type Reference } from './searches'
import { SNAPSHOT_FILE, type ApiSnapshot } from './snapshot'

/** What Laravel answered when this run began (global-setup.ts). */
export const snapshot = JSON.parse(readFileSync(SNAPSHOT_FILE, 'utf8')) as ApiSnapshot

export const firstRentListing = snapshot.feeds.rentP1[0]!
export const firstRentListingOnPage2 = snapshot.feeds.rentP2[0]!
export const firstSaleListing = snapshot.feeds.saleP1[0]!
export const amenityId = snapshot.amenities[0]?.amenities[0]?.id ?? ''
export const { threePhotoSaleId, unscoredId } = snapshot

/** A pin of the rent map that is not on the first page of the rent feed: it can only come from the map endpoint. */
export const pinOnlyId = ((): string => {
  const onFirstPage = new Set(snapshot.feeds.rentP1.map(listing => listing.id))
  const id = snapshot.rentPins.find(pin => !onFirstPage.has(pin.id))?.id
  if (id === undefined) {
    throw new Error('Every rent pin is also on the first page')
  }
  return id
})()

/** The total Laravel gave for a search a spec counts; the search must be listed in searches.ts. */
export function totalOf(query: SearchQuery): number {
  const total = snapshot.totals[toApiQuery(countQuery(query))]
  if (total === undefined) {
    throw new Error(`No total for ${toApiQuery(query)}: add the search to countedSearches() in searches.ts`)
  }
  return total
}

/**
 * A number as a pattern, with any space between groups of three. Written
 * here rather than borrowed from the app's formatter, so a test cannot pass
 * by reusing the code it checks.
 */
export function digits(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\\s')
}

/** The rent feed's heading for a total: "4 285 logements", "1 logement". */
export const rentCount = (total: number): RegExp => new RegExp(`^${digits(total)}\\slogements?$`)

/** The sale feed's heading for a total: "715 biens à vendre". */
export const saleCount = (total: number): RegExp => new RegExp(`^${digits(total)}\\sbiens? à vendre$`)
```

Then replace the helpers that read the tree and the property types, and the `EMPTY_SEARCH` constant:

```ts
export function locationId(name: string): string {
  const hood = neighbourhoods(snapshot.tree).find(node => node.name === name)
  if (!hood) {
    throw new Error(`No neighbourhood ${name}`)
  }
  return hood.id
}

export function typeId(name: string): string {
  const type = snapshot.propertyTypes.find(item => item.name === name)
  if (!type) {
    throw new Error(`No property type ${name}`)
  }
  return type.id
}

const reference: Reference = { locationId, typeId, amenityIds: snapshot.amenities.flatMap(category => category.amenities.map(amenity => amenity.id)) }

export const EMPTY_SEARCH: SearchQuery = emptySearch(reference)
export const EMPTY_SEARCH_WITH_AMENITIES: SearchQuery = { ...EMPTY_SEARCH, amenity_ids: reference.amenityIds.slice(0, 4) }
```

At the bottom, replace `detailOf`, `feedOf`, `uncapturedPinId` and `imageCountOf` with:

```ts
/** The full detail of a listing the snapshot holds. */
export function detailOf(id: string): Listing {
  const listing = snapshot.details[id]
  if (listing === undefined) {
    throw new Error(`No detail for ${id} in the snapshot: global-setup.ts fetches the first of each feed and the special cases`)
  }
  return listing
}
```

Re-add `neighbourhoods` to the `search-query` import. Keep `hydrated`, `choose`, `searchPath`, the map stub, `test`, `pushRoute`, `watchMapLibreDownloads` and `collectCspViolations` exactly as they are. Tighten the `` `${digits(total)}\\slogements?` `` pattern if the app ever shows "0 logement".

- [ ] **Step 6: Counts from the snapshot in the specs**

Replace each literal count and each fixture read. Every listed line must change; there are 20 count literals in total.

**`test/browser/search.spec.ts`**
- Import `rentCount`, `saleCount`, `totalOf`, `digits`, `snapshot` and `EMPTY_SEARCH_WITH_AMENITIES` from `./support`.
- Above the tests, add:

```ts
const rent = () => rentCount(totalOf({ type: 'rent' }))
const sale = () => saleCount(totalOf({ type: 'sale' }))
const makepe = () => rentCount(totalOf({ type: 'rent', location_id: locationId('Makepe') }))
const emptyIn = (name: string) => totalOf({ ...EMPTY_SEARCH, location_id: locationId(name) })
const looserCount = () => totalOf({ ...EMPTY_SEARCH, max_price: 90000 })
const plural = (n: number) => (n >= 2 ? 'logements' : 'logement')
```

- Every `toHaveText(/^4\s285\slogements$/)` → `toHaveText(rent())`.
- Every `toHaveText(/^715\sbiens à vendre$/)` → `toHaveText(sale())`.
- Every `toHaveText(/^196\slogements$/)` → `toHaveText(makepe())`.
- `'Bonanjo · 6'` (three places) → `new RegExp(\`^Bonanjo · ${digits(emptyIn('Bonanjo'))}$\`)`.
- The heading after clicking it, `/^6\slogements$/` → `rentCount(emptyIn('Bonanjo'))`.
- `'Akwa · 7'` → `new RegExp(\`^Akwa · ${digits(emptyIn('Akwa'))}$\`)`.
- `/^Jusqu’à 90\s000 FCFA · 9 logements$/` (two places) → `new RegExp(\`^Jusqu’à 90\\s000 FCFA · ${digits(looserCount())}\\s${plural(looserCount())}$\`)`.
- `'Page 1 sur 179'` → `` `Page 1 sur ${snapshot.rentLastPage}` ``, and likewise `'Page 2 sur 179'`.
- In `the filter sheet applies a type and a bedroom count`, first set:

```ts
  const narrowed = totalOf({ type: 'rent', location_id: locationId('Makepe'), property_type_id: typeId('Apartment'), min_bedrooms: 1, max_bedrooms: 1 })
```

  Then `'Voir 8 logements'` (two places) → `new RegExp(\`^Voir ${digits(narrowed)}\\s${plural(narrowed)}$\`)`, and `/^8\slogements$/` → `rentCount(narrowed)`.
- Add the fan-out test (spec §2; #28 item 2):

```ts
test('an empty search counts at most eight alternatives, whatever the URL holds', async ({ page }) => {
  const counts: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname === '/api/listings' && url.searchParams.get('per_page') === '1') {
      counts.push(request.url())
    }
  })
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  await pushRoute(page, searchPath(EMPTY_SEARCH_WITH_AMENITIES))
  await expect(page.getByRole('heading', { name: 'Aucun logement ne correspond' })).toBeVisible()
  expect(counts.length).toBeGreaterThan(0)
  expect(counts.length).toBeLessThanOrEqual(8)
})
```

  It navigates on the client so the count requests run in the browser, where Playwright sees them.

**`test/browser/listing.spec.ts`**
- Import `threePhotoSaleId` and `unscoredId`; drop `feedOf` and `imageCountOf`.
- `on a phone, every photo of a three-photo listing is reachable`: replace the first line and both `firstSaleListing.id` uses with `threePhotoSaleId`. Delete `expect(imageCountOf(firstSaleListing.id)).toBe(3)`; global setup guarantees it.
- `the visit fee is stated as paid directly to the agent`: replace the literal with:

```ts
  const fee = Number(detailOf(firstRentListing.id).visit_fee)
  await expect(page.locator('.booking')).toContainText(new RegExp(`Frais de visite : ${digits(fee)} FCFA, payés directement à l’agent\\.`))
```

- `an agent without a trust score shows no score`: replace its first two lines with `await page.goto(\`/annonce/${unscoredId}\`)`.

**`test/browser/home.spec.ts`**
- `/^4\s285\slogements$/` → `rentCount(totalOf({ type: 'rent' }))`.
- `/^196\slogements$/` → `rentCount(totalOf({ type: 'rent', location_id: locationId('Makepe') }))`.
- Import `rentCount` and `totalOf`.

**`test/browser/gates.spec.ts`**: no count literals. It keeps `EMPTY_SEARCH`, `firstRentListing` and `firstSaleListing` from `support`, which now come from the snapshot.

Then check that no literal is left:

```bash
grep -nE "4\\\\s285|715\\\\s|196\\\\s|· 6'|· 7'|· 9 |sur 179|Voir 8|3\\\\s000|fixtures/" test/browser/*.ts
```

Expected: no output.

- [ ] **Step 7: Run the browser suite**

Run: `npm run build && npm run test:browser`
Expected: all green. `test/browser/.api-snapshot.json` exists and is ignored (`git status --short` does not list it).

- [ ] **Step 8: Prove the snapshot is what the specs compare against**

1. In the local backend, set one rental to draft and reload:

```bash
cd /d/laragon/www/drim-home
php artisan tinker --execute 'App\Models\MarketActivity::where("status","active")->where("type","rent")->latest()->first()->update(["status" => "draft"]);'
```

2. Back in `drim-home-fo`, run `npm run test:browser -- search.spec.ts`. Expected: green. The rent total moved, the snapshot moved with it, and nothing was edited.
3. Restore the catalogue:

```bash
cd /d/laragon/www/drim-home && php artisan migrate:fresh --seed && php artisan demo:seed
```

4. In `test/browser/support.ts`, temporarily change `rentCount` to `` `^${digits(total + 1)}…` ``. The rent heading tests must FAIL. Restore it.

- [ ] **Step 9: Commit**

```bash
git add test/browser playwright.config.ts .gitignore
git commit -m "test(browser): expectations from a live snapshot, not the fixtures

global-setup asks Laravel for the reference data, the first feed pages, the
totals of every counted search and the special-case listings, and checks the
seed properties the specs rely on. Counts are matched with a grouping
pattern written in the tests, never the app's formatter.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task C7: Retire the fixtures

**Files to delete** (spec §5):
- `fixtures/` (all 293 files)
- `server/utils/fixtures.ts` and `server/utils/fixture-path.ts`
- `server/routes/fixture-media/` (the whole directory)
- `scripts/capture-fixtures.mjs` (and `scripts/` if it is then empty)
- `app/components/FixtureNotice.vue` and `app/utils/not-captured.ts`
- `.gitattributes` (its only rule is `fixtures/** text eol=lf`)
- `test/unit/fixtures.test.ts`, `test/unit/fixture-path.test.ts` and `test/unit/not-captured.test.ts`

**Files to modify:**
- `package.json`: drop `fixtures:capture` and `fixtures:check`.
- `nuxt.config.ts`: drop `nitro.serverAssets` and its comment, and the `fileURLToPath` import if it is no longer used.
- `shared/utils/search-query.ts`: drop `fixtureKeys`, and update the docblocks that mention fixture keys.
- `test/unit/search-query.test.ts`: drop `fixtureKeys` from the import and the `names fixtures by the same canonical query` test. Rename the two "without changing the fixture key" tests to "…without changing the Laravel query".
- `test/nuxt/factories.ts`: media variant URLs `/fixture-media/m/…` → `https://drim-home.test/storage/m/…`.
- `app/error.vue`: drop the `notCaptured` branch.
- `app/pages/recherche.vue`: drop `notCaptured` and `<FixtureNotice>`.
- `app/components/SearchMap.vue`: every pins error is now a real failure.

- [ ] **Step 1: Delete**

```bash
git rm -r -q fixtures server/utils/fixtures.ts server/utils/fixture-path.ts server/routes/fixture-media scripts/capture-fixtures.mjs app/components/FixtureNotice.vue app/utils/not-captured.ts .gitattributes test/unit/fixtures.test.ts test/unit/fixture-path.test.ts test/unit/not-captured.test.ts
```

- [ ] **Step 2: Rewrite what referred to them**

`app/error.vue`, script:

```ts
import type { NuxtError } from '#app'

/** French, calm, and always one link away from somewhere useful. */
const props = defineProps<{ error: NuxtError }>()

const notFound = computed(() => props.error.statusCode === 404)
const eyebrow = computed(() => `Erreur ${props.error.statusCode}`)
const heading = computed(() => notFound.value ? 'Cette page est introuvable' : 'Une erreur est survenue')
const lede = computed(() => notFound.value ? 'L’annonce a peut-être été retirée, ou le lien est incomplet.' : 'Réessayez dans un instant.')

useSeoMeta({ title: () => `${notFound.value ? 'Page introuvable' : 'Erreur'} · DrymHome` })
```

In its template, the two buttons become one:

```vue
      <BaseButton variant="primary" @click="clearError({ redirect: '/' })">Retour à l’accueil</BaseButton>
```

`app/pages/recherche.vue`: delete `const notCaptured = computed(() => isNotCaptured(error.value));`. In the template, delete `<FixtureNotice v-if="notCaptured" />` and change the next line's `v-else-if="error"` to `v-if="error"`.

`app/components/SearchMap.vue`: replace the comment and line

```ts
/**
 * An uncaptured search is explained by the list beside the map; the map stays
 * empty and silent rather than contradicting it with a failure notice.
 */
const pinsUnavailable = computed(() => Boolean(error.value) && !isNotCaptured(error.value))
```

with:

```ts
/** The pins could not be loaded: the map says so, and the list beside it still works. */
const pinsUnavailable = computed(() => Boolean(error.value))
```

`shared/utils/search-query.ts`:
- Delete the `fixtureKeys` export.
- In `toApiQuery()`'s docblock, replace "Laravel ignores parameter order; a fixture key does not." with "One search therefore has one spelling, which Laravel's cache keys on."

`nuxt.config.ts`:
- Delete the `nitro: { serverAssets: … }` entry and its two comment lines.
- Delete `import { fileURLToPath } from 'node:url'` if nothing else uses it.

`package.json`: delete the `fixtures:capture` and `fixtures:check` lines.

- [ ] **Step 3: Check that nothing refers to the fixtures any more**

```bash
grep -rnE "fixture-media|fixtureKeys|readFixture|fixturePath|isNotCaptured|FixtureNotice|fixtures:(capture|check)|not-captured|serverAssets" app server shared test scripts nuxt.config.ts package.json 2>/dev/null
```

Expected: no output. Playwright's `page` fixture in `support.ts` and `browser-fixture.test.ts` is a different meaning of "fixture" and stays.

- [ ] **Step 4: Run every suite**

```bash
npm run typecheck && npm run test:unit && npm run test:nuxt && npm run test:api
npm run build && npm run test:browser
```

Expected: all green. `ls .output/server/chunks` shows no fixture assets.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: retire the Phase B fixtures

The routes, the tests and CI all run on the live Laravel now. Both demo limits
go with them: every combination returns real results and every pin opens its
listing.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task C8: CI on a seeded Laravel

⚠️ **This step needs the user.** Create a read-only deploy key:

```bash
ssh-keygen -t ed25519 -N "" -C "drim-home-fo CI (read-only)" -f "/c/Users/jtuku/AppData/Local/Temp/claude/D--laragon-www-drim-home/7e7a3585-3b0e-4ae9-bc10-49a184e38247/scratchpad/backend_deploy_key"
```

1. The public half goes to `kiri1101/drim-home` → Settings → Deploy keys, with **write access unchecked**. Or run `gh repo deploy-key add <path>.pub --repo kiri1101/drim-home --title "drim-home-fo CI (read-only)"`.
2. The private half goes to the client repository's secret `BACKEND_DEPLOY_KEY`, with `gh secret set BACKEND_DEPLOY_KEY --repo kiri1101/drim-home-fo < <path>`.
3. Then delete both files from the scratchpad.

Both are outward-facing actions, so ask before running them.

**Files:**
- Rewrite: `.github/workflows/app.yml`

- [ ] **Step 1: Write the workflow**

```yaml
name: App

# Every gate the app has, on every PR into main, against a real Laravel
# (spec §6). The backend is checked out with a read-only deploy key: the
# branch of the same name when it exists, so paired work is tested together
# before either side merges, otherwise main. It is seeded with the demo
# catalogue and served on 127.0.0.1:8000. The mockup gates keep their own
# workflow: they import no dependencies and stay fast.
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  app:
    name: Typecheck, tests, build, browser
    runs-on: ubuntu-latest

    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_DB: drim_home
          POSTGRES_USER: postgres
          POSTGRES_PASSWORD: postgres
        ports:
          - 5432:5432
        options: >-
          --health-cmd "pg_isready -U postgres"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
      redis:
        image: redis:8
        ports:
          - 6379:6379
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    env:
      NUXT_API_BASE: http://127.0.0.1:8000
      NUXT_MEDIA_ORIGIN: http://127.0.0.1:8000

    steps:
      - uses: actions/checkout@v4

      - name: Check out the backend branch of the same name
        id: paired
        continue-on-error: true
        uses: actions/checkout@v4
        with:
          repository: kiri1101/drim-home
          ref: ${{ github.head_ref || github.ref_name }}
          ssh-key: ${{ secrets.BACKEND_DEPLOY_KEY }}
          path: backend

      - name: Otherwise, check out the backend's main
        if: steps.paired.outcome == 'failure'
        uses: actions/checkout@v4
        with:
          repository: kiri1101/drim-home
          ref: main
          ssh-key: ${{ secrets.BACKEND_DEPLOY_KEY }}
          path: backend

      - uses: shivammathur/setup-php@v2
        with:
          php-version: '8.4'
          extensions: mbstring, dom, fileinfo, curl, zip, bcmath, gd, intl, openssl, pdo, pdo_pgsql, pgsql, simplexml, redis
          coverage: none

      - uses: ramsey/composer-install@v4
        with:
          working-directory: backend

      # `php artisan serve` re-reads .env in its worker and drops most of the
      # parent's environment, so every value goes into .env, not the job's env.
      - name: Configure the backend
        working-directory: backend
        run: |
          cp .env.example .env
          set_env() { sed -i "/^$1=/d" .env; echo "$1=$2" >> .env; }
          set_env APP_ENV local
          set_env APP_DEBUG false
          set_env APP_URL http://127.0.0.1:8000
          set_env DB_CONNECTION pgsql
          set_env DB_HOST 127.0.0.1
          set_env DB_PORT 5432
          set_env DB_DATABASE drim_home
          set_env DB_USERNAME postgres
          set_env DB_PASSWORD postgres
          set_env CACHE_STORE redis
          set_env REDIS_HOST 127.0.0.1
          set_env TRUSTED_PROXIES 127.0.0.1
          set_env MAIL_MAILER log
          set_env API_RATE_LIMIT_PER_MINUTE 100000
          set_env PUBLIC_RATE_LIMIT_PER_MINUTE 100000
          set_env API_RATE_LIMIT_PER_IP_PER_MINUTE 1000000
          php artisan key:generate

      - name: Restore the demo photo variants
        uses: actions/cache@v4
        with:
          path: backend/storage/app/public/demo
          key: demo-photos-${{ hashFiles('backend/database/seeders/demo-photos/**') }}

      - name: Seed the backend
        working-directory: backend
        run: |
          start=$(date +%s)
          php artisan migrate:fresh --seed --force
          php artisan demo:seed
          php artisan storage:link
          echo "Seeding took $(( $(date +%s) - start ))s"

      - name: Serve the backend
        working-directory: backend
        run: |
          PHP_CLI_SERVER_WORKERS=4 nohup php artisan serve --host=127.0.0.1 --port=8000 > "$RUNNER_TEMP/laravel.log" 2>&1 &
          for attempt in $(seq 1 30); do
            if curl -fsS http://127.0.0.1:8000/up > /dev/null; then
              exit 0
            fi
            sleep 1
          done
          echo "Laravel did not come up:"
          cat "$RUNNER_TEMP/laravel.log"
          exit 1

      - uses: actions/setup-node@v4
        with:
          node-version: '24'
          cache: npm

      - run: npm ci
      - run: npm run typecheck
      - run: npm run test:unit
      - run: npm run test:nuxt
      - run: npm run test:api
      - run: npm run build
      - run: npx playwright install --with-deps chromium
      - run: npm run test:browser

      - name: Laravel's log, when something failed
        if: failure()
        run: cat "$RUNNER_TEMP/laravel.log" backend/storage/logs/*.log 2>/dev/null || true
```

`PHP_CLI_SERVER_WORKERS` is one of the variables `php artisan serve` passes through. Four workers let the Nuxt server's concurrent calls run in parallel; PHP's built-in server serves one request at a time otherwise.

- [ ] **Step 2: Push and watch the first run**

```bash
git add .github/workflows/app.yml
git commit -m "ci(app): run every gate against a seeded Laravel

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -u origin feat/c1-live-data
gh run watch --repo kiri1101/drim-home-fo --exit-status
```

Expected: green. The deploy key must already exist (the note above).

- [ ] **Step 3: Measure the seed** (spec §6, "Run time")

Read the `Seeding took …s` line, and the job's total time.

If seeding dominates the run (say, more than half of it), file an issue on drim-home-fo: "CI: cache a database dump keyed on the backend commit". Quote the numbers in it. Do not build the dump cache in this PR unless the user asks: the spec names it as the fallback, not as a requirement.

---

### Task C9: Local setup, project notes, and the client PR

**Files:**
- Modify: `README.md` ("Running the app")
- Create: `.env.example`
- Modify: `CLAUDE.md` (Architecture, Commands, Traps)

- [ ] **Step 1: `.env.example`**

```dotenv
# Where the Nuxt server reaches Laravel (server only, read when the server starts).
# Plain HTTP locally: Node does not trust Laragon's local certificate authority.
NUXT_API_BASE=http://drim-home.test
# Milliseconds before a call to Laravel gives up (504).
NUXT_API_TIMEOUT_MS=8000
# true only behind a reverse proxy we run, so X-Forwarded-For can be believed.
NUXT_TRUST_PROXY=false
# Origin of the backend's APP_URL: listing photos load from its /storage (read at build time, for the CSP).
NUXT_MEDIA_ORIGIN=https://drim-home.test
# Map style (read at build time, for the CSP).
NUXT_PUBLIC_MAP_STYLE_URL=https://tiles.openfreemap.org/styles/positron
```

- [ ] **Step 2: README**

Replace the README's body from `## Running the app` to the end with:

````markdown
## Running the app

**Prerequisites.**
- Node 24.
- The backend at `D:\laragon\www\drim-home`, served by Laragon as `drim-home.test`, with Redis running and PHP's `redis` extension enabled.
- Run the commands below from Bash (Git Bash on Windows), not PowerShell.

**The backend, once.** Seed the demo catalogue and its photos, then raise the backend's rate limits for development: every browser test comes from one machine.

```bash
# in D:\laragon\www\drim-home
php artisan migrate:fresh --seed && php artisan demo:seed && php artisan storage:link
# in its .env: API_RATE_LIMIT_PER_MINUTE=100000, PUBLIC_RATE_LIMIT_PER_MINUTE=100000,
# API_RATE_LIMIT_PER_IP_PER_MINUTE=1000000, then: php artisan config:clear
```

**This app.** `cp .env.example .env`. The defaults point at `drim-home.test`.

```bash
npm install
npm run dev            # http://localhost:3000
```

The device cookie is `Secure`, which browsers accept on `localhost` only. Opened from another machine's address over plain HTTP, every request gets a new device id, so only the per-IP limit applies.

**Tests.** They run against the live backend; the browser tests snapshot what it says before they start.

```bash
npm run typecheck
npm run test:unit && npm run test:nuxt && npm run test:api
npm run build && npm run test:browser   # the browser tests run against the built server
npm run verify:mockups
```
````

- [ ] **Step 3: `CLAUDE.md`**

- **Architecture.** Replace the first bullet with: "Pages fetch only `/api/*` server routes, and those routes reach Laravel through `server/utils/laravel.ts`, the only way the Nuxt server talks to the backend. Every call forwards the visitor (`server/middleware/visitor.ts`); a server-rendered page must use `useRequestFetch()` or `useFetch()`, never a bare `$fetch`, or its calls lose the visitor."
- **Architecture.** In the second bullet, replace "URL, route query and fixture key" with "URL, route query and Laravel query".
- **Commands.** Delete the `fixtures:capture` / `fixtures:check` line.
- **Traps.** Delete the two fixture traps (`eol=lf`, and "keeps no value imports"). Add:
  - **The visitor crosses in-process calls by header, never by context.** Nitro gives an internal fetch only `_platform` and `waitUntil`. The middleware writes the visitor into the request's own headers with a per-process key; `useRequestFetch()` forwards them.
  - **`NUXT_MEDIA_ORIGIN` must equal the origin of the backend's `APP_URL`,** or every photo is blocked by the CSP. It is read at build time, like the map origin. `test/e2e/api.test.ts` checks the two agree.

- [ ] **Step 4: Final gate, push, and the PR**

```bash
npm run typecheck && npm run test:unit && npm run test:nuxt && npm run test:api && npm run build && npm run test:browser && npm run verify:mockups
git add README.md .env.example CLAUDE.md
git commit -m "docs: running the app on the live backend

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push
gh pr create --base main --title "Phase C1: the client on live data" --body "$(cat <<'EOF'
## Summary
- The six server routes reach Laravel through `laravel()`, forwarding the visitor (IP, a `__Host-drym_did` device id, User-Agent, Accept-Language).
- Reference data is cached here for 10 minutes; photos load from Laravel's storage, which the CSP allows.
- Upstream failures map to 502/503/504, and 429 passes through. A failed search page answers 503 or 429 with Retry-After, and a page past the end redirects to the last one.
- The empty state's counts are bounded (at most 8), and its looser links keep the sort.
- The fixtures are retired. Browser tests read a live snapshot, and CI runs against a seeded Laravel.

Closes drim-home-fo#28

Spec: `docs/superpowers/specs/2026-10-16-client-app-phase-c1-live-data-design.md`. Plan: `docs/superpowers/plans/2026-10-16-client-app-phase-c1-live-data.md`.

## Test plan
- [ ] CI green against the seeded backend
- [ ] `test:api`: visitor forwarding (also through server rendering), device cookie, gateway statuses, Nitro reference cache
- [ ] Browser suite green on the live snapshot, every gate at all six widths with no CSP violation

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
)"
```

Report the link and wait for CI. **Do not merge.** After the user merges, check that drim-home-fo#28 closed; GitHub closes only the first issue a keyword names.

- [ ] **Step 5: Record the phase**

- In the backend's `plan/context.md`, add a Phase C1 section. It holds what C2 to C5 build on:
  - `laravel()` is the only way to Laravel;
  - the visitor travels by header and per-process key;
  - catalogue payloads must stay viewer-independent, so C4's hearts come from a separate request;
  - #201 must be settled before deploying.
- Update the memory entry `project_implementation_progress.md` with the three PRs and their state.
- Commit `plan/context.md` on a docs branch in the backend and open a PR for it, as was done for Phase B (#200).

---

## Self-review (done while writing; kept for the executor)

**Spec coverage**

| Spec requirement | Where it is done |
|---|---|
| §1 data path | C2 (visitor), C3 (`laravel()`, routes, `runtimeConfig`, CSP origin, `useRequestFetch`) |
| §1 backend | B1 (proxy trust), B2 (limits, `public`) |
| §2 caching | B3 (Redis), B4 (cache), B5 (invalidation), and the C3 Nitro cache test |
| §3 errors | C1 (mapping), C3 (passthrough, logging), C4 (page statuses and redirect), C5 (#28 items 2 and 4) |
| §4 photos | B7 (pool and guards), B8 (curation), B9 (`demo:photos`, seed, no avatars) |
| §5 retiring the fixtures | C3 (uncaptured tests), C7 (files and code) |
| §6 tests and CI | C3 (`test:api` live), C6 (snapshot), C8 (CI), C9 (local setup) |
| §7 order of work | B1–B6 → B7–B10 → C0–C9 |

- Success criterion 7 (`VerifyProductionSafety`) is B7. Criteria 8 and 9 are B2, B4 and B5.
- #28 items 1 and 3 are C4; item 7 is C3; items 2 and 4 are C5; item 5 (logging) is C1 and C3; item 6 (the fixture-mode noise) is C7; item 8 (the CSP image origin) is C3.

**Open questions the spec gave the plan**
- **The visitor context:** settled while planning. The header handoff is in C2, and C3's e2e test proves it.
- **The guest country fence locally and in CI:** Laravel sees `127.0.0.1`, which infers no country, so guests get the unfenced catalogue. C3's `serves the rent and the sale feed exactly as Laravel does` compares against Laravel asked from the same address, so a fence would show as a mismatch rather than pass silently.
- **CI seeding time:** measured in C8, Step 3.

**Names across tasks:**
- `CatalogueCache::{LISTINGS, REFERENCE, remember, bump, batch, version}`: B4 → B5, B9;
- `MediaPipeline::{poolVariantPath, buildPoolVariants}` and `Media::isPooled()`: B7 → B9;
- `DemoPhotoPool::{photos, directory, sourcePath, pick}`: B9;
- `UpstreamOutcome` and `upstreamError`: C1 → C3;
- `Visitor` and `inheritedVisitor`: C2 → C3;
- `upstreamFailure`: C4;
- `looserSearch`: C5;
- `totalOf`, `rentCount`, `saleCount`, `digits`, `EMPTY_SEARCH_WITH_AMENITIES`, `threePhotoSaleId` and `unscoredId`: C6.
