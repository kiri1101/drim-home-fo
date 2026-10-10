# Client app Phase B, Stages 2–3 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Capture the seeded backend's public API into committed, deterministic fixtures, and build the three public Nuxt pages that carry the six approved screens on top of them — tested, server-rendered, and production-built.

**Architecture:** Pages fetch only from Nuxt server routes that mirror the public API one-for-one; in Phase B each route reads a captured fixture by a canonical key, and at integration only the route bodies change. One shared module (`shared/utils/search-query.ts`) owns the search model and produces the page URL, the server-route query and the fixture key, so the capture script and the server routes cannot disagree. Components port the approved mockup's CSS nearly unchanged on top of Tailwind v4 theme tokens copied verbatim from the mockup.

**Tech Stack:** Nuxt 4.6 (Nitro 2, h3 1), Vue 3.5, Tailwind CSS 4.3 (`@tailwindcss/vite`), MapLibre GL 6.13, nuxt-security 2.6, Vitest 5 + `@nuxt/test-utils` 4.3 + happy-dom, Playwright 1.64, Node 24. Backend task: Laravel 13, Pest 4, PostgreSQL.

**Spec:** `docs/superpowers/specs/2026-10-05-client-app-phase-b-design.md` (Stages 2 and 3). Phase A, for the design rules it carries in: `docs/superpowers/specs/2026-09-20-client-app-mockups-design.md`. The approved visual reference: `design/mockups/hifi-review.html`.

## Decisions this plan takes — confirm at review

Each one is recorded in a GitHub issue; none is silent.

| # | Decision | Why | Issue |
|---|---|---|---|
| 1 | Task 1 (backend) fixes three capture prerequisites first: an upper-bound filter sent alone is rejected (422); reference-data UUIDs are random on every fresh seed; demo text is Latin lorem | Each one makes fixtures wrong or non-deterministic | drim-home#185, #193, #189 |
| 2 | **PrimeVue 4.5.5, unstyled** — a headless `Dialog` for the filter sheet and the photo viewer; the neighbourhood field stays a native `<select>` | The user's decision (2026-10-10). PrimeVue supplies focus containment, Escape, mask dismissal, scroll locking and focus return; our tokens supply every pixel through pass-through. Pinned exactly: npm's `latest` tag is the commercially licensed 5.x | drim-home-fo#9 |
| 3 | The 10+ photo strip shows two photos and a "+N" cell | The feed payload carries at most three images per tile (Stage 1 contract) | drim-home-fo#9 |
| 4 | No "Surface" chip on the sale feed | The API has no size filter | drim-home#190, drim-home-fo#9 |
| 5 | Map style: OpenFreeMap `positron` for Phase B, held at city zoom (`minZoom: 9`); style URL is configuration | No key, vector tiles; launch decision stays open | drim-home-fo#3 |
| 6 | The client formats map pin prices itself and ignores the API's `price_label` | The API's label is English-formatted (`18.5M`) and the spec wants one price formatter | drim-home#187 |
| 7 | Property-type names render as the API sends them (English until #166) | Translation belongs server-side; the client is already forward-compatible | drim-home#166 |
| 8 | The CSP ships **enforced**, not report-only | A browser test asserts zero CSP violations on every page, which is stronger evidence than a report endpoint nobody reads | drim-home-fo#6 |
| 9 | Seeded photos are served by a Phase B placeholder route (`/fixture-media/…`) | Seeded media have dimensions and variants but no bytes | drim-home-fo#4 |

## Global Constraints

- Node **24**, npm 11; Nuxt **4.6.x** (Nitro **2** — `useStorage`, `defineEventHandler`, h3 1). Run builds and tests from **Bash**, never PowerShell (PowerShell 5.1 turns stderr warnings into a failed exit code).
- Dependencies added by this plan, and no others: `tailwindcss@^4.3.3`, `@tailwindcss/vite@^4.3.3`, `maplibre-gl@^6.13.0`, `nuxt-security@^2.6.0`; dev: `vitest@^5.0.3`, `@nuxt/test-utils@^4.3.3`, `@vue/test-utils@^2.4.6`, `happy-dom@^20.0.11`, `@playwright/test@^1.64.0`, `typescript`, `vue-tsc`; and, from Task 9, **`primevue@4.5.5` exactly** (`--save-exact`) — never 5.x, and neither `@primevue/nuxt-module` nor a theme package (unstyled mode needs neither). Every installed `primevue`, `@primevue/*` and `@primeuix/*` package must stay MIT — `test/unit/licences.test.ts` enforces it.
- French default: `<html lang="fr">`; every user-facing string is French; apostrophes in copy are typographic `’` (U+2019), never `'`.
- Fonts are self-hosted from `public/fonts/` — Montserrat (UI, 400–600) and Fraunces (display, 500–700). No webfont CDN at runtime.
- Tokens are copied **verbatim** from `design/mockups/hifi-review.html` `:root` (all except the review-only `--frame-h`): shell `#FAF7F2`, surface `#FFFFFF`, ink `#1A1A17`, muted `#6B6560`, hairline `#E7E1D8`, action `#C2410C`, trust `#0F766E`, warning `#B45309`, danger `#B91C1C`, border-control `#8A8279`; spacing 4/8/12/16/24/32/48/64 px; radius card 10px, input 8px, chip 999px; one shadow `0 12px 32px -12px rgba(26,26,23,.28)` for overlays and sheets only; type scale 12/14/16/18/22/28/36/48 px.
- **Trust colour is reserved**: `--color-trust` appears only in `TrustScore` and `TrustBadge`.
- **No money-custody language** anywhere. The denylist (from `design/mockups/verify-copy.mjs`): `escrow`, `wallet`, `séquestre`, `paiement sécurisé`, `secure payment`, `fonds protégés`, `protected funds`, `porte-monnaie`, `acompte`, `versement`, `paiement en ligne`, `remboursement garanti`, `nous encaissons`, `caution en ligne`.
- **`/mois` attaches to rent and never to sale** — only `formatPrice()` decides a price unit.
- Touch targets ≥ 44 × 44 px (map price pins excepted, as on every map).
- Breakpoints are Tailwind's: sm 640, md 768, lg 1024, xl 1280, 2xl 1536. **Page layout responds to the viewport** with classic `@media (max-width: N.98px)` queries (range syntax needs iOS 16.4+, too new for the launch market); the mockup's `@container (max-width:1023px)` becomes `@media (max-width:1023.98px)`.
- API facts: `per_page` max is **50** (feed uses 24, home 8, counts 1); trust is a decimal string (`"61.37"`) shown rounded (`Confiance 61`); an empty `variants` map arrives as `[]` (drim-home#192); listing coordinates are `lat`/`long`, tree and map use `lat`/`lng` (drim-home#188); `/listings/map` takes no `location_id` or `max_bedrooms` (drim-home#164).
- Fixtures: committed, pretty-printed JSON with recursively sorted keys; regeneration against a freshly reset backend must produce **no diff**.
- Server routes mirror the API one-for-one: `/api/listings`, `/api/listings/[id]`, `/api/listings/map`, `/api/locations/tree`, `/api/property-types`, `/api/amenities`.
- Commit after every task; messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Repos and branches: Task 1 in `D:\laragon\www\drim-home` on `fix/phase-b-capture-prereqs`, from an up-to-date `main`; Tasks 2–17 in `D:\laragon\www\drim-home-fo` on `feat/phase-b-client`, which already exists — it carries this plan's commit, so the plan ships with the code it describes.

## Review Focus

The five inputs a person will meet that the spec does not name, most likely first. Each has its test in the owning task.

1. **An agent with no trust score** (3 of the 25 seeded agents) → no score is shown, never `Confiance 0` or `NaN`. *Task 8 (`ListingTile`), Task 14 (agent card).*
2. **A photo without variants** — a video cover, an unprocessed or a concealed image (`variants: []`) → the paper placeholder, never a broken image. *Task 8 (`PhotoFrame`).*
3. **A hand-edited or stale search URL** (`?type=foo&min_bedrooms=-1&page=abc&amenity_ids=nope`) → normalised to a valid search, never a 500. *Task 4 (unit), Task 13 (browser).*
4. **An unknown or removed listing id** → a French 404 page, not a 500. *Task 7 (route), Task 14 (browser).*
5. **The map cannot start** — WebGL unavailable or the style unreachable → a short message inside the map panel while the list keeps working. *Task 11 (component), Task 13 (browser, style request aborted).*

---

## File structure

```
drim-home (backend, Task 1)
  app/Http/Requests/Listing/SearchListingRequest.php     modify: upper bounds alone are valid
  app/Http/Requests/Listing/MapListingRequest.php        modify: same for max_price
  database/seeders/Support/ReferenceUuid.php             create: uuid5 pinning for reference rows
  database/seeders/{PropertyType,Location,AmenityCategory,Amenity}Seeder.php   modify: pin uuids
  database/seeders/DemoContentSeeder.php                 modify: French titles, descriptions, alt texts
  tests/Feature/Listing/UpperBoundFilterTest.php         create
  tests/Feature/Database/ReferenceSeedTest.php           modify: deterministic uuids
  tests/Feature/Database/DemoContentSeederTest.php       modify: French copy
  plan/changelog/devLog.md, prodLog.md                   modify

drim-home-fo (client, Tasks 2–17)
  nuxt.config.ts                     Tailwind, fonts, runtime config, server assets, security
  vitest.config.ts                   projects: unit (node) · nuxt (happy-dom) · e2e (built server)
  playwright.config.ts               browser tests against the production build
  .github/workflows/app.yml          typecheck · vitest · build · playwright
  app/
    app.vue, error.vue
    plugins/primevue.ts              PrimeVue 4.5.5, unstyled — behaviour only
    assets/css/main.css              @font-face, @theme tokens, base, shared layout classes
    components/                      BaseButton BaseChip BaseCard SegmentedControl PhotoFrame
                                     TrustScore TrustBadge ListingTile TopNav LocationField
                                     FilterBar FilterSheet EmptyState FixtureNotice MapPanel PhotoDialog
    composables/useHoveredListing.ts, useReferenceData.ts
    pages/index.vue, recherche.vue, annonce/[id].vue
    utils/tile-ladder.ts, search-ui.ts
  shared/
    types/api.ts                     wire types of the public API
    utils/search-query.ts            search model, serialisations, fixture keys, relaxations (no value imports)
    utils/format.ts                  numbers, prices, pins, trust, area
    utils/labels.ts                  French copy builders
    utils/media.ts                   srcset builder
  server/
    utils/fixtures.ts                manifest lookup + media URL localisation
    api/…                            six routes
    routes/fixture-media/m/[id]/[file].get.ts   placeholder image bytes
  scripts/capture-fixtures.mjs       capture and --check
  fixtures/                          committed captures + manifest.json
  public/fonts/                      four woff2 files
  test/unit · test/nuxt · test/e2e · test/browser
```

---

### Task 1: Backend capture prerequisites (`drim-home`)

Three defects that would make the fixtures wrong or non-deterministic, in one backend PR.

**Files:**
- Modify: `app/Http/Requests/Listing/SearchListingRequest.php`, `app/Http/Requests/Listing/MapListingRequest.php`
- Create: `database/seeders/Support/ReferenceUuid.php`
- Modify: `database/seeders/PropertyTypeSeeder.php`, `LocationSeeder.php`, `AmenityCategorySeeder.php`, `AmenitySeeder.php`, `DemoContentSeeder.php`
- Test: `tests/Feature/Listing/UpperBoundFilterTest.php` (create), `tests/Feature/Database/ReferenceSeedTest.php`, `tests/Feature/Database/DemoContentSeederTest.php`
- Modify: `plan/changelog/devLog.md`, `plan/changelog/prodLog.md`

**Interfaces:**
- Produces: `GET /api/v1/listings?max_price=…` and `?max_bedrooms=…` without a lower bound return 200; `GET /api/v1/listings/map?max_price=…` likewise. Reference rows carry `uuid5(ReferenceUuid::NAMESPACE, "<table>:<natural key>")`. Seeded titles match `^(Chambre|Studio|Appartement|Maison|Terrain|Local commercial|Entrepôt) à `.
- Every non-text column of the demo catalogue stays byte-identical (Step 13 proves it), so the counts later tasks assert — rent 4,285, sale 715, Makepe rent 196, Makepe + Apartment + 1 bedroom 8 — still hold.

- [ ] **Step 1: Branch**

```bash
cd /d/laragon/www/drim-home && git checkout main && git pull --ff-only && git checkout -b fix/phase-b-capture-prereqs
```

- [ ] **Step 2: Write the failing upper-bound tests** — create `tests/Feature/Listing/UpperBoundFilterTest.php`:

```php
<?php

declare(strict_types=1);

use App\Models\Location;
use App\Models\MarketActivity;
use App\Models\Property;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

/**
 * Three active listings at 50k / 100k / 150k with 1 / 2 / 3 bedrooms. Every
 * bound below splits them, so a bound that is ignored — rather than rejected
 * — fails these tests too.
 *
 * @return list<MarketActivity>
 */
function upperBoundListings(): array
{
    $location = Location::factory()->create(['lat' => 4.05, 'long' => 9.73]);

    return collect([[50_000, 1], [100_000, 2], [150_000, 3]])
        ->map(fn (array $row): MarketActivity => MarketActivity::factory()->active()->create([
            'price' => $row[0],
            'property_id' => Property::factory()->create([
                'location_id' => $location->id,
                'bedrooms' => $row[1],
            ])->id,
        ]))
        ->all();
}

it('filters the feed by a maximum price sent without a minimum', function (): void {
    [$cheap, $middle] = upperBoundListings();

    $ids = $this->getJson('/api/v1/listings?max_price=100000')->assertOk()->json('data.*.id');

    expect($ids)->toEqualCanonicalizing([$cheap->uuid, $middle->uuid]);
});

it('filters the feed by a maximum bedroom count sent without a minimum', function (): void {
    [$cheap, $middle] = upperBoundListings();

    $ids = $this->getJson('/api/v1/listings?max_bedrooms=2')->assertOk()->json('data.*.id');

    expect($ids)->toEqualCanonicalizing([$cheap->uuid, $middle->uuid]);
});

it('filters map pins by a maximum price sent without a minimum', function (): void {
    [$cheap, $middle] = upperBoundListings();

    $ids = $this->getJson('/api/v1/listings/map?max_price=100000')->assertOk()->json('data.*.id');

    expect($ids)->toEqualCanonicalizing([$cheap->uuid, $middle->uuid]);
});

it('still rejects an upper bound below the lower bound', function (): void {
    $this->getJson('/api/v1/listings?min_price=100000&max_price=50000')
        ->assertUnprocessable()->assertJsonValidationErrors('max_price');
    $this->getJson('/api/v1/listings?min_bedrooms=3&max_bedrooms=1')
        ->assertUnprocessable()->assertJsonValidationErrors('max_bedrooms');
    $this->getJson('/api/v1/listings/map?min_price=100000&max_price=50000')
        ->assertUnprocessable()->assertJsonValidationErrors('max_price');
});
```

- [ ] **Step 3: Run and watch them fail**

Run: `php artisan test --compact tests/Feature/Listing/UpperBoundFilterTest.php`
Expected: the three "without a minimum" tests FAIL with `Expected response status code [200] but received 422`; the last test passes.

- [ ] **Step 4: Fix both requests.** In `SearchListingRequest::rules()` replace the two rules:

```php
            'max_price' => ['nullable', 'numeric', 'min:0', Rule::when($this->filled('min_price'), ['gte:min_price'])],
```
```php
            'max_bedrooms' => ['nullable', 'integer', 'min:0', Rule::when($this->filled('min_bedrooms'), ['gte:min_bedrooms'])],
```

In `MapListingRequest::rules()` replace `max_price` the same way. Above each changed rule add:

```php
            /*
             * `gte:<field>` fails when <field> is absent, so a bare upper
             * bound — "under 100 000 FCFA" — was rejected (#185). Compare only
             * when the lower bound is present.
             */
```

- [ ] **Step 5: Run the tests — PASS.** Then prove them: revert one `Rule::when` at a time to `'gte:min_price'` / `'gte:min_bedrooms'`, run the file, and confirm the matching test goes red with a 422; restore. `git diff` must show only the intended change.

- [ ] **Step 6: Commit**

```bash
git add app/Http/Requests/Listing tests/Feature/Listing/UpperBoundFilterTest.php
git commit -m "fix(listings): accept an upper price or bedroom bound sent alone (#185)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 7: Write the failing determinism test** — append to `tests/Feature/Database/ReferenceSeedTest.php` (add the `use` lines at the top with the others):

```php
use App\Models\Amenity;
use App\Models\AmenityCategory;
use App\Models\Location;
use App\Models\PropertyType;
use Database\Seeders\AmenityCategorySeeder;
use Database\Seeders\AmenitySeeder;
use Database\Seeders\LocationSeeder;
use Database\Seeders\PropertyTypeSeeder;
use Database\Seeders\Support\ReferenceUuid;
```

```php
it('gives every reference row the uuid of its natural key, so a fresh seed reproduces it', function (): void {
    $this->seed([PropertyTypeSeeder::class, LocationSeeder::class, AmenityCategorySeeder::class, AmenitySeeder::class]);

    PropertyType::all()->each(fn (PropertyType $type) => expect($type->uuid)
        ->toBe(ReferenceUuid::for('property_types', $type->name)));

    AmenityCategory::all()->each(fn (AmenityCategory $category) => expect($category->uuid)
        ->toBe(ReferenceUuid::for('amenity_categories', $category->name)));

    Amenity::with('category')->get()->each(fn (Amenity $amenity) => expect($amenity->uuid)
        ->toBe(ReferenceUuid::for('amenities', "{$amenity->category->name}/{$amenity->name}")));

    $cameroon = Location::query()->whereNull('parent_id')->where('name', 'Cameroon')->sole();
    $douala = Location::query()->where('parent_id', $cameroon->id)->where('name', 'Douala')->sole();

    expect($cameroon->uuid)->toBe(ReferenceUuid::for('locations', 'Cameroon'))
        ->and($douala->uuid)->toBe(ReferenceUuid::for('locations', 'Cameroon/Douala'));

    Location::query()->where('parent_id', $douala->id)->get()->each(fn (Location $hood) => expect($hood->uuid)
        ->toBe(ReferenceUuid::for('locations', "Cameroon/Douala/{$hood->name}")));
});
```

If `Amenity` names its category relation differently, read `app/Models/Amenity.php` and use that name.

- [ ] **Step 8: Run it — FAIL** with `Class "Database\Seeders\Support\ReferenceUuid" not found`.

- [ ] **Step 9: Create `database/seeders/Support/ReferenceUuid.php`**

```php
<?php

declare(strict_types=1);

namespace Database\Seeders\Support;

use Illuminate\Support\Str;
use Ramsey\Uuid\Uuid;
use Ramsey\Uuid\UuidInterface;

/**
 * Deterministic UUIDs for seeded reference data.
 *
 * `HasUuid` draws a random v4 UUID on create, so every `migrate:fresh --seed`
 * gave Akwa or "Apartment" a new id — and every fixture that embeds one, or
 * filters by one, changed with it (#193). Pinning the id to the row's natural
 * key makes a fresh seed reproduce it. Only rows a seeder *creates* are
 * affected: existing rows on QA or production keep the id they already have.
 */
final class ReferenceUuid
{
    /** Fixed namespace for reference-data uuid5 values. Never change it. */
    public const NAMESPACE = 'a3d1f6e2-7c4b-4e8a-9b1d-2f6c8e0a5b37';

    public static function for(string $table, string $naturalKey): string
    {
        return self::uuid($table, $naturalKey)->toString();
    }

    /**
     * Run a create-or-update with the next generated UUID pinned to this row.
     *
     * @template T
     *
     * @param  callable(): T  $write
     * @return T
     */
    public static function pinned(string $table, string $naturalKey, callable $write): mixed
    {
        Str::createUuidsUsing(fn (): UuidInterface => self::uuid($table, $naturalKey));

        try {
            return $write();
        } finally {
            Str::createUuidsNormally();
        }
    }

    private static function uuid(string $table, string $naturalKey): UuidInterface
    {
        return Uuid::uuid5(self::NAMESPACE, "{$table}:{$naturalKey}");
    }
}
```

- [ ] **Step 10: Pin the four seeders.** Keep `updateOrCreate` where it is — it is how corrections to these seeder-owned rows ship (no admin API edits them). Wrap each write:

`PropertyTypeSeeder::run()`:
```php
        foreach ($types as $type) {
            ReferenceUuid::pinned('property_types', $type['name'], fn () => PropertyType::updateOrCreate(
                ['name' => $type['name']],
                $type,
            ));
        }
```

`AmenityCategorySeeder::run()`:
```php
        foreach ($categories as $category) {
            ReferenceUuid::pinned('amenity_categories', $category['name'], fn () => AmenityCategory::updateOrCreate(
                ['name' => $category['name']],
                $category,
            ));
        }
```

`AmenitySeeder::run()` inner loop:
```php
            foreach ($names as $name) {
                ReferenceUuid::pinned('amenities', "{$categoryName}/{$name}", fn () => Amenity::withTrashed()->firstOrCreate(
                    ['name' => $name],
                    ['amenity_category_id' => $category->id, 'is_active' => true],
                ));
            }
```

`LocationSeeder::run()`:
```php
        $cameroon = ReferenceUuid::pinned('locations', 'Cameroon', fn () => Location::withTrashed()->firstOrCreate(
            ['parent_id' => null, 'type' => LocationType::Country, 'name' => 'Cameroon'],
        ));

        $douala = ReferenceUuid::pinned('locations', 'Cameroon/Douala', fn () => Location::withTrashed()->firstOrCreate(
            ['parent_id' => $cameroon->id, 'type' => LocationType::City, 'name' => 'Douala'],
            ['lat' => 4.0511, 'long' => 9.7679],
        ));
```
and in the neighbourhood loop:
```php
            ReferenceUuid::pinned('locations', "Cameroon/Douala/{$neighborhood['name']}", fn () => Location::withTrashed()->firstOrCreate(
                ['parent_id' => $douala->id, 'type' => LocationType::Neighborhood, 'name' => $neighborhood['name']],
                ['lat' => $neighborhood['lat'], 'long' => $neighborhood['long']],
            ));
```

Add `use Database\Seeders\Support\ReferenceUuid;` to each file.

- [ ] **Step 11: Run the reference tests — PASS** (`php artisan test --compact tests/Feature/Database/ReferenceSeedTest.php`). Prove it: remove the `ReferenceUuid::pinned(...)` wrapper from `PropertyTypeSeeder` only, run, watch the property-type expectation fail; restore. Commit:

```bash
git add database/seeders tests/Feature/Database/ReferenceSeedTest.php
git commit -m "fix(seeders): pin reference-data uuids to their natural keys (#193)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 12: Record the demo catalogue's non-text fingerprint BEFORE the text change**

```bash
php artisan migrate:fresh --seed && php artisan demo:seed --count=392
php artisan tinker --execute 'echo hash("sha256", json_encode([DB::table("market_activities")->orderBy("id")->get(["uuid","type","price","available_from","created_at"]), DB::table("properties")->orderBy("id")->get(["uuid","location_id","property_type_id","bedrooms","bathrooms","toilets","size","is_furnished"]), DB::table("media")->orderBy("id")->get(["uuid","url","width","height","is_primary","order","size","mime_type"]), DB::table("trust_scores")->orderBy("id")->get(["user_id","score"])])).PHP_EOL;'
```

Write the printed hash into the task report as **H1**.

- [ ] **Step 13: Write the failing French-copy test** — append to `tests/Feature/Database/DemoContentSeederTest.php`:

```php
it('writes its copy in French, with typographic apostrophes', function (): void {
    seedDemoReferenceData();
    seedDemoCatalogue(49);

    $titles = Property::query()->pluck('title');

    expect($titles)->each->toMatch('/^(Chambre|Studio|Appartement|Maison|Terrain|Local commercial|Entrepôt) à /u');

    $copy = $titles
        ->merge(Property::query()->pluck('description'))
        ->merge(Media::query()->pluck('alt_text'))
        ->merge(DB::table('profiles')->whereNotNull('bio')->pluck('bio'))
        ->merge(DB::table('profiles')->whereNotNull('agency_name')->pluck('agency_name'))
        ->filter();

    // Faker's Latin, and the ASCII apostrophe the copy gate forbids.
    $latin = '/\b(lorem|ipsum|dolor|amet|consectetur|voluptas|voluptatem|quia|sed|aut|eius|nesciunt)\b/iu';

    foreach ($copy as $text) {
        expect(preg_match($latin, $text))->toBe(0, "Latin placeholder in: {$text}")
            ->and(preg_match("/\\p{L}'\\p{L}/u", $text))->toBe(0, "ASCII apostrophe in: {$text}");
    }
});
```

- [ ] **Step 14: Run it — FAIL** (titles are lorem).

- [ ] **Step 15: Implement French text in `DemoContentSeeder`.** Add these constants after `BIOS`:

```php
    /**
     * French nouns for the seeded property types. Titles are written in French
     * whatever language the reference data is in (#166).
     */
    private const TYPE_NOUNS = [
        'Room' => 'Chambre',
        'Studio' => 'Studio',
        'Apartment' => 'Appartement',
        'House' => 'Maison',
        'Land' => 'Terrain',
        'Commercial' => 'Local commercial',
        'Industrial' => 'Entrepôt',
    ];

    /** "What, and where" — the shape agents actually write. No elision traps: always "à". */
    private const TITLE_PATTERNS = [
        '%s à %s',
        '%s à %s, proche des commodités',
        '%s à %s, rue calme',
        '%s à %s, accès facile',
    ];

    private const RESIDENTIAL_SENTENCES = [
        'Lumineux et bien ventilé, avec de grandes ouvertures sur l’extérieur.',
        'Cuisine équipée et rangements dans chaque pièce.',
        'Eau courante et compteur prépayé au nom du locataire.',
        'Quartier calme, à quelques minutes à pied des commerces.',
        'Accès fermé et gardien présent la nuit.',
        'Carrelage neuf et peinture refaite récemment.',
        'Proche d’un axe de taxis et des écoles du quartier.',
        'Balcon ou cour selon l’étage, pratique pour sécher le linge.',
        'Visite possible en semaine et le samedi matin.',
        'Entretien des parties communes compris dans le loyer.',
        'Groupe électrogène partagé pour les coupures.',
        'Stationnement possible dans la cour fermée.',
    ];

    private const LAND_SENTENCES = [
        'Terrain plat, accessible par une route praticable toute l’année.',
        'Bornage récent, documents disponibles à la visite.',
        'Adapté à un projet résidentiel ou à un petit immeuble.',
    ];

    private const COMMERCIAL_SENTENCES = [
        'Grande façade visible depuis la route, fort passage.',
        'Arrivée électrique triphasée et point d’eau.',
        'Accès facile pour les livraisons, stationnement à proximité.',
    ];

    private const PHOTO_CAPTIONS = [
        'Façade', 'Séjour', 'Cuisine', 'Chambre', 'Salle de bain', 'Vue depuis la fenêtre',
        'Entrée', 'Couloir', 'Balcon', 'Cour', 'Détail des finitions', 'Extérieur',
    ];
```

Replace every ASCII `\'` inside `AGENCY_NAMES` and `BIOS` with `’` (e.g. `zone d\'activité` → `zone d’activité`); find them with `grep -n "\\\\'" database/seeders/DemoContentSeeder.php`.

In `seedCatalogue()`, give the property its text (the factory still makes its own faker calls first, so the random stream — and every other column — is unchanged):

```php
            $property = Property::factory()->create([
                'owner_id' => $agent->id,
                'location_id' => $location->id,
                'property_type_id' => $propertyType->id,
                'title' => $this->titleFor($propertyType, $location, $i),
                'description' => $this->descriptionFor($propertyType, $i),
                ...$this->roomsFor($propertyType),
            ]);
```

and pass the type to the media seeding: `$this->seedPropertyMedia($property, $propertyType, $i);`. Change that method's signature to `private function seedPropertyMedia(Property $property, PropertyType $propertyType, int $i): void` and add to its `create([...])`:

```php
                'alt_text' => $isVideo ? 'Visite en vidéo' : $this->captionFor($propertyType, $position),
```

In `describeProfile()` add `'alt_text' => 'Photo de profil',` to the avatar's `create([...])`.

Add the three helpers before `roomsFor()`:

```php
    /**
     * A French title: what the property is, and where.
     */
    private function titleFor(PropertyType $propertyType, Location $location, int $i): string
    {
        $noun = self::TYPE_NOUNS[$propertyType->name] ?? $propertyType->name;

        return sprintf(self::TITLE_PATTERNS[$i % count(self::TITLE_PATTERNS)], $noun, $location->name);
    }

    /**
     * Three distinct sentences from the bank that fits the type. On the
     * twelve-sentence bank, offsets 0, 4 and 8 can never collide.
     */
    private function descriptionFor(PropertyType $propertyType, int $i): string
    {
        $bank = match ($propertyType->name) {
            'Land' => self::LAND_SENTENCES,
            'Commercial', 'Industrial' => self::COMMERCIAL_SENTENCES,
            default => self::RESIDENTIAL_SENTENCES,
        };

        if (count($bank) <= 3) {
            return implode(' ', $bank);
        }

        $size = count($bank);

        return implode(' ', [$bank[$i % $size], $bank[($i + 4) % $size], $bank[($i + 8) % $size]]);
    }

    /**
     * Alt text by upload position. Land and business premises get a neutral
     * caption — "Cuisine" on a plot of land would be nonsense.
     */
    private function captionFor(PropertyType $propertyType, int $position): string
    {
        if (in_array($propertyType->name, ['Land', 'Commercial', 'Industrial'], true)) {
            return sprintf('Vue %d', $position + 1);
        }

        return self::PHOTO_CAPTIONS[$position % count(self::PHOTO_CAPTIONS)];
    }
```

Add `use App\Models\Location;` if it is not already imported.

- [ ] **Step 16: Run the seeder tests — PASS** (`php artisan test --compact tests/Feature/Database`). Prove the new test: drop the `'title' => …` line, run, watch it fail on the title pattern; restore.

- [ ] **Step 17: Prove nothing else moved.** Re-run the Step 12 commands. The hash must equal **H1** exactly. If it differs, stop: a change consumed faker or touched another column — find it before continuing.

- [ ] **Step 18: Full suite, formatting, changelog**

```bash
vendor/bin/pint --dirty --format agent
php artisan test --compact
```
Expected: all green. Add a **Phase B Stage 2 prerequisites** entry at the top of `plan/changelog/devLog.md` and `plan/changelog/prodLog.md`, mirroring the format of the entry below it: the three fixes (#185, #193, #189); prodLog notes it is **additive** (no breaking response change; reference rows created from now on get deterministic uuids, existing rows keep theirs) and that no deploy step is needed.

- [ ] **Step 19: Commit, push, PR**

```bash
git add database/seeders tests/Feature/Database plan/changelog
git commit -m "feat(demo): French titles, descriptions and alt texts in the demo catalogue (#189)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -u origin fix/phase-b-capture-prereqs
cat > /tmp/phase-b-prereqs-pr.md <<'EOF'
## What

Three backend prerequisites for capturing the Phase B client fixtures:

- An upper price or bedroom bound sent alone is accepted on `/listings` and `/listings/map` (it was rejected with 422).
- Reference rows (locations, property types, amenity categories, amenities) get a uuid5 of their natural key when a seeder creates them, so a fresh seed reproduces every fixture key. Existing rows keep their ids.
- The demo catalogue's titles, descriptions and alt texts are French. Every other column is byte-identical — the non-text fingerprint was checked before and after.

Additive: no breaking response change, no deploy step.

Closes #185
Closes #189
Closes #193

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
gh pr create --base main --title "fix: Phase B capture prerequisites" --body-file /tmp/phase-b-prereqs-pr.md
```

Each issue has **its own closing keyword**, one per line — a comma list after one `Closes` closes only the first. Confirm CI starts on the PR.

- [ ] **Step 20: Leave the backend ready for capture**

```bash
php artisan migrate:fresh --seed && php artisan demo:seed
```
Expected: 5,000 listings. Task 6 captures from this state. (Merging the PR is the user's call and is not required for the capture.)

---

### Task 2: Tooling — dependencies, test runners, CI

**Files:**
- Modify: `package.json`, `nuxt.config.ts`, `.gitignore`
- Create: `vitest.config.ts`, `playwright.config.ts`, `.github/workflows/app.yml`, `app/app.vue` (replace), `test/unit/runner.test.ts`, `test/e2e/render.test.ts`, `test/browser/render.spec.ts`

**Interfaces:**
- Produces npm scripts used by every later task: `test:unit`, `test:nuxt`, `test:api`, `test:browser`, `typecheck`, `build`, `fixtures:capture`, `fixtures:check`.

- [ ] **Step 1: Branch and install**

```bash
cd /d/laragon/www/drim-home-fo && git checkout feat/phase-b-client && git status --short
npm install maplibre-gl@^6.13.0 nuxt-security@^2.6.0
npm install -D tailwindcss@^4.3.3 @tailwindcss/vite@^4.3.3 vitest@^5.0.3 @nuxt/test-utils@^4.3.3 @vue/test-utils@^2.4.6 happy-dom@^20.0.11 @playwright/test@^1.64.0 typescript vue-tsc
npx playwright install chromium
```

If npm asks to approve install scripts, do not approve blanket; check `./node_modules/.bin/esbuild --version` first (the stack skill's rule: a binary shipped through optional dependencies needs no script).

- [ ] **Step 2: Scripts** — set `scripts` in `package.json` (keep the existing mockup scripts):

```json
    "build": "nuxt build",
    "dev": "nuxt dev",
    "preview": "nuxt preview",
    "postinstall": "nuxt prepare",
    "typecheck": "nuxt typecheck",
    "test:unit": "vitest run --project unit",
    "test:nuxt": "vitest run --project nuxt",
    "test:api": "vitest run --project e2e",
    "test:browser": "playwright test",
    "fixtures:capture": "node scripts/capture-fixtures.mjs",
    "fixtures:check": "node scripts/capture-fixtures.mjs --check",
```

- [ ] **Step 3: `vitest.config.ts`** (shape from the Nuxt 4 testing guide):

```ts
import { defineConfig } from 'vitest/config'
import { defineVitestProject } from '@nuxt/test-utils/config'

export default defineConfig({
  test: {
    projects: [
      {
        test: { name: 'unit', include: ['test/unit/**/*.test.ts'], environment: 'node' },
      },
      {
        // Builds the app and serves it; slow, so one file holds all route checks.
        test: {
          name: 'e2e',
          include: ['test/e2e/**/*.test.ts'],
          environment: 'node',
          testTimeout: 60_000,
          hookTimeout: 400_000,
        },
      },
      await defineVitestProject({
        test: { name: 'nuxt', include: ['test/nuxt/**/*.test.ts'], environment: 'nuxt' },
      }),
    ],
  },
})
```

- [ ] **Step 4: `playwright.config.ts`**

```ts
import { defineConfig, devices } from '@playwright/test'

const PORT = 3123

/**
 * Browser tests run against the PRODUCTION build (`npm run build` first): the
 * security headers, the CSP and the extracted CSS only exist there.
 */
export default defineConfig({
  testDir: 'test/browser',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'fr-FR',
    timezoneId: 'Africa/Douala',
  },
  projects: [
    {
      name: 'chromium',
      // MapLibre needs WebGL; headless Chromium provides it through SwiftShader.
      use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
    },
  ],
  webServer: {
    command: 'node .output/server/index.mjs',
    url: `http://localhost:${PORT}`,
    env: { PORT: String(PORT) },
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
```

- [ ] **Step 5: Write the three runner tests (they fail: nothing renders French yet)**

`test/unit/runner.test.ts`:
```ts
import { describe, expect, it } from 'vitest'

describe('unit runner', () => {
  it('runs TypeScript in a plain Node environment', () => {
    expect(typeof window).toBe('undefined')
  })
})
```

`test/e2e/render.test.ts`:
```ts
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { $fetch, setup } from '@nuxt/test-utils/e2e'

describe('server rendering', async () => {
  await setup({ rootDir: fileURLToPath(new URL('../..', import.meta.url)), server: true })

  it('renders the document in French', async () => {
    const html = await $fetch<string>('/')
    expect(html).toContain('<html lang="fr"')
  })
})
```

`test/browser/render.spec.ts`:
```ts
import { expect, test } from '@playwright/test'

test('the production build serves a French document', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
})
```

- [ ] **Step 6: Run — the e2e and browser tests FAIL** (`lang` is not set): `npm run test:unit` passes; `npm run test:api` fails on `lang="fr"`.

- [ ] **Step 7: Minimal config and app shell**

`nuxt.config.ts`:
```ts
// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      title: 'DrymHome',
      meta: [{ name: 'theme-color', content: '#FAF7F2' }],
    },
  },
})
```

`app/app.vue`:
```vue
<template>
  <NuxtRouteAnnouncer />
  <NuxtPage />
</template>
```

Create `app/pages/index.vue` as a placeholder the home task replaces:
```vue
<template>
  <main>
    <h1>DrymHome</h1>
  </main>
</template>
```

Append to `.gitignore`:
```
test-results/
playwright-report/
review-screens/
```

- [ ] **Step 8: Run everything — PASS**

```bash
npm run test:unit && npm run test:api && npm run build > /tmp/build.log 2>&1; echo "build exit=$?"; npm run test:browser && npm run typecheck
```
Expected: all pass, `build exit=0`.

- [ ] **Step 9: CI** — create `.github/workflows/app.yml`:

```yaml
name: App

# Every gate the app has, on every PR into main. The mockup gates keep their
# own workflow: they import no dependencies and stay fast.
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  app:
    name: Typecheck, tests, build, browser
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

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
```

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json nuxt.config.ts vitest.config.ts playwright.config.ts .gitignore .github/workflows/app.yml app test
git commit -m "build: test runners, browser tests and CI for the Nuxt app

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Tokens, fonts and primitives

**Files:**
- Create: `app/assets/css/main.css`, `public/fonts/montserrat-latin.woff2`, `montserrat-latin-ext.woff2`, `fraunces-latin.woff2`, `fraunces-latin-ext.woff2`
- Create: `app/components/BaseButton.vue`, `BaseChip.vue`, `BaseCard.vue`, `SegmentedControl.vue`
- Modify: `nuxt.config.ts`
- Test: `test/unit/tokens.test.ts`, `test/unit/trust-colour.test.ts`, `test/nuxt/primitives.test.ts`

**Interfaces:**
- Produces components: `<BaseButton :to? variant?="default|primary|ghost" block? type?="button|submit">`, `<BaseChip :active? :to? toggle? as?="button|span">`, `<BaseCard as?="div">`, `<SegmentedControl v-model name legend :options="{value,label}[]">`.
- Produces global classes: `.wrap .eyebrow .lede .meta .row-between .chips .grow .hairline .input .masonry .visually-hidden`.

- [ ] **Step 1: Write the failing token-drift test** — `test/unit/tokens.test.ts`:

```ts
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * The mockup is the approved design and its contrast gate measures its own
 * `:root`. The app's tokens are a copy; this test is what keeps the copy honest,
 * so the contrast proof carries over to the app.
 */
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

function declarations(block: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const match of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    out.set(match[1], match[2].trim().replace(/\s+/g, ' '))
  }
  return out
}

const mockup = declarations(read('design/mockups/hifi-review.html').match(/:root\s*\{([\s\S]*?)\}/)![1])
const app = declarations(read('app/assets/css/main.css').match(/@theme static\s*\{([\s\S]*?)\n\}/)![1])

describe('design tokens', () => {
  it('copies every mockup token into the app verbatim', () => {
    for (const [name, value] of mockup) {
      if (name === '--frame-h') {
        continue // the review frame's height; not a product token
      }
      expect(app.get(name), name).toBe(value)
    }
  })

  it('defines no colour the approved design does not have', () => {
    const colours = [...app.keys()].filter(name => name.startsWith('--color-') && name !== '--color-*')
    expect(colours.sort()).toEqual([...mockup.keys()].filter(name => name.startsWith('--color-')).sort())
  })
})
```

- [ ] **Step 2: Write the failing trust-colour test** — `test/unit/trust-colour.test.ts`:

```ts
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * "The moment teal is used for a non-trust affordance, every verification
 * badge on the platform loses its meaning" (Phase A spec). The rule is
 * enforced here, not left to review.
 */
const APP = fileURLToPath(new URL('../../app', import.meta.url))
const ALLOWED = new Set(['assets/css/main.css', 'components/TrustScore.vue', 'components/TrustBadge.vue'])
const TRUST = /--color-trust|\b(?:text|bg|border|ring|fill|stroke|outline|decoration)-trust\b/

describe('trust colour', () => {
  it('appears only in the trust components and the token definition', () => {
    const offenders = (readdirSync(APP, { recursive: true }) as string[])
      .filter(file => /\.(vue|css|ts)$/.test(file))
      .map(file => relative(APP, join(APP, file)).replaceAll('\\', '/'))
      .filter(file => !ALLOWED.has(file) && TRUST.test(readFileSync(join(APP, file), 'utf8')))
    expect(offenders).toEqual([])
  })
})
```

(Task 8 adds a second case once the trust components exist. Prove this one there, too.)

- [ ] **Step 3: Run `npx vitest run --project unit test/unit/tokens.test.ts` — FAIL** (`main.css` missing).

- [ ] **Step 4: Fonts.** Download the four woff2 files (Google serves variable fonts; one file covers the weight range):

```bash
mkdir -p public/fonts
curl -sL -o public/fonts/montserrat-latin.woff2     https://fonts.gstatic.com/s/montserrat/v31/JTUSjIg1_i6t8kCHKm459Wlhyw.woff2
curl -sL -o public/fonts/montserrat-latin-ext.woff2 https://fonts.gstatic.com/s/montserrat/v31/JTUSjIg1_i6t8kCHKm459Wdhyzbi.woff2
curl -sL -o public/fonts/fraunces-latin.woff2       https://fonts.gstatic.com/s/fraunces/v38/6NU78FyLNQOQZAnv9bYEvDiIdE9Ea92uemAk_WBq8U_9v0c2Wa0KxC9TeA.woff2
curl -sL -o public/fonts/fraunces-latin-ext.woff2   https://fonts.gstatic.com/s/fraunces/v38/6NU78FyLNQOQZAnv9bYEvDiIdE9Ea92uemAk_WBq8U_9v0c2Wa0KxCFTeO-U.woff2
file public/fonts/*.woff2
```
Expected: four `Web Open Font Format (Version 2)` files. (Both families are SIL OFL; self-hosting is permitted.)

- [ ] **Step 5: `app/assets/css/main.css`**

```css
@import "tailwindcss";

/*
 * Fonts are self-hosted: a public page must not depend on a third party to
 * render, and a font request to Google on every visit is a privacy cost.
 * Each family is one variable file per subset; `latin` already covers French
 * (Œ/œ included), so `latin-ext` downloads only when a page needs it.
 */
@font-face {
  font-family: "Montserrat";
  font-style: normal;
  font-weight: 400 600;
  font-display: swap;
  src: url("/fonts/montserrat-latin.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}
@font-face {
  font-family: "Montserrat";
  font-style: normal;
  font-weight: 400 600;
  font-display: swap;
  src: url("/fonts/montserrat-latin-ext.woff2") format("woff2");
  unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
}
@font-face {
  font-family: "Fraunces";
  font-style: normal;
  font-weight: 500 700;
  font-display: swap;
  src: url("/fonts/fraunces-latin.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
}
@font-face {
  font-family: "Fraunces";
  font-style: normal;
  font-weight: 500 700;
  font-display: swap;
  src: url("/fonts/fraunces-latin-ext.woff2") format("woff2");
  unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF;
}

/*
 * Copied verbatim from design/mockups/hifi-review.html `:root` and held there
 * by test/unit/tokens.test.ts. `static` emits every variable whether or not a
 * utility uses it — the component CSS reads them directly. The default colour
 * palette is cleared so only the approved colours exist.
 */
@theme static {
  --color-*: initial;
  --color-shell: #FAF7F2;
  --color-surface: #FFFFFF;
  --color-ink: #1A1A17;
  --color-muted: #6B6560;
  --color-hairline: #E7E1D8;
  --color-action: #C2410C;
  --color-trust: #0F766E;
  --color-warning: #B45309;
  --color-danger: #B91C1C;
  --color-border-control: #8A8279;

  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 24px;
  --space-6: 32px;
  --space-7: 48px;
  --space-8: 64px;

  --radius-card: 10px;
  --radius-input: 8px;
  --radius-chip: 999px;

  --shadow-overlay: 0 12px 32px -12px rgba(26,26,23,.28);

  --font-ui: "Montserrat",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  --font-display: "Fraunces",Georgia,"Times New Roman",serif;
  --text-xs: 12px;
  --text-sm: 14px;
  --text-base: 16px;
  --text-lg: 18px;
  --text-xl: 22px;
  --text-2xl: 28px;
  --text-3xl: 36px;
  --text-4xl: 48px;
}

@layer base {
  /* Light only, deliberately: without this the browser darkens native controls. */
  :root { color-scheme: light; }
  body {
    margin: 0;
    background: var(--color-shell);
    color: var(--color-ink);
    font-family: var(--font-ui);
    font-size: var(--text-sm);
    line-height: 1.5;
  }
  h1, h2 { font-family: var(--font-display); font-weight: 700; line-height: 1.15; margin: 0; text-wrap: balance; }
  h2 { font-size: var(--text-2xl); }
  h3 { font-size: var(--text-lg); font-weight: 600; margin: var(--space-2) 0 var(--space-1); }
  :where(a, button, input, select, summary, [tabindex]):focus-visible {
    outline: 2px solid var(--color-action);
    outline-offset: 2px;
    border-radius: var(--radius-input);
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
  }
}

@layer components {
  .wrap { max-width: 1180px; margin: 0 auto; padding: 0 var(--space-4); }
  .eyebrow { margin: 0; color: var(--color-muted); font-size: var(--text-xs); letter-spacing: .12em; text-transform: uppercase; }
  .lede { color: var(--color-muted); font-size: var(--text-base); max-width: 58ch; }
  .meta { color: var(--color-muted); font-size: var(--text-sm); }
  .row-between { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
  .chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .grow { flex: 1; }
  .hairline { border: 0; border-top: 1px solid var(--color-hairline); margin: 0; }
  .input {
    display: flex; align-items: center; gap: var(--space-2); min-height: 44px; padding: 0 var(--space-3);
    border: 1px solid var(--color-border-control); border-radius: var(--radius-input);
    background: var(--color-surface); color: var(--color-ink); font-size: var(--text-sm);
  }
  .input select, .input input { flex: 1; min-width: 0; min-height: 42px; border: 0; background: transparent; font: inherit; color: inherit; }
  .input select:focus-visible, .input input:focus-visible { outline: none; }
  .input:focus-within { outline: 2px solid var(--color-action); outline-offset: 2px; }
  .masonry { column-count: 3; column-gap: var(--space-3); }
  .visually-hidden {
    position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
  }
  @media (max-width: 1023.98px) { .masonry { column-count: 2; } }
  @media (max-width: 639.98px) { .masonry { column-gap: var(--space-2); } }
}
```

- [ ] **Step 6: Wire Tailwind and the fonts** — `nuxt.config.ts` becomes:

```ts
import tailwindcss from '@tailwindcss/vite'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  // Both are required: the plugin compiles Tailwind, the css entry loads the
  // sheet. Either alone produces no CSS and no error.
  css: ['~/assets/css/main.css'],
  vite: { plugins: [tailwindcss()] },
  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      title: 'DrymHome',
      meta: [{ name: 'theme-color', content: '#FAF7F2' }],
      link: [
        { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/montserrat-latin.woff2', crossorigin: 'anonymous' },
        { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/fraunces-latin.woff2', crossorigin: 'anonymous' },
      ],
    },
  },
})
```

- [ ] **Step 7: Run the token test — PASS.** Prove it: change `--color-trust` in `main.css` to `#0F766F`, run, watch it fail with `--color-trust`; restore.

- [ ] **Step 8: Write the failing primitive tests** — `test/nuxt/primitives.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import BaseButton from '~/components/BaseButton.vue'
import BaseChip from '~/components/BaseChip.vue'
import SegmentedControl from '~/components/SegmentedControl.vue'

describe('BaseButton', () => {
  it('renders a real link when it navigates, so it works without JavaScript', async () => {
    const button = await mountSuspended(BaseButton, { props: { to: '/recherche' }, slots: { default: () => 'Explorer' } })
    expect(button.element.tagName).toBe('A')
    expect(button.attributes('href')).toBe('/recherche')
  })

  it('renders a button of the requested type otherwise', async () => {
    const button = await mountSuspended(BaseButton, { props: { type: 'submit', variant: 'primary' }, slots: { default: () => 'Rechercher' } })
    expect(button.element.tagName).toBe('BUTTON')
    expect(button.attributes('type')).toBe('submit')
    expect(button.classes()).toContain('btn--primary')
  })
})

describe('BaseChip', () => {
  it('reports its pressed state when it is a toggle', async () => {
    const chip = await mountSuspended(BaseChip, { props: { active: true, toggle: true }, slots: { default: () => 'Meublé' } })
    expect(chip.attributes('aria-pressed')).toBe('true')
    expect(chip.classes()).toContain('chip--on')
  })

  it('renders as a plain label when it is not interactive', async () => {
    const chip = await mountSuspended(BaseChip, { props: { as: 'span' }, slots: { default: () => 'Parking' } })
    expect(chip.element.tagName).toBe('SPAN')
  })
})

describe('SegmentedControl', () => {
  const options = [{ value: 'rent', label: 'Louer' }, { value: 'sale', label: 'Acheter' }]

  it('is a radio group, so the keyboard and a plain form submit both work', async () => {
    const control = await mountSuspended(SegmentedControl, { props: { modelValue: 'rent', name: 'type', legend: 'Type d’annonce', options } })
    const radios = control.findAll('input[type="radio"]')
    expect(radios).toHaveLength(2)
    expect(radios.map(r => r.attributes('name'))).toEqual(['type', 'type'])
    expect((radios[0].element as HTMLInputElement).checked).toBe(true)
    expect(control.find('label.is-on').text()).toBe('Louer')
  })

  it('emits the chosen value', async () => {
    const control = await mountSuspended(SegmentedControl, { props: { modelValue: 'rent', name: 'type', legend: 'Type d’annonce', options } })
    await control.findAll('input[type="radio"]')[1].setValue(true)
    expect(control.emitted('update:modelValue')?.at(-1)).toEqual(['sale'])
  })
})
```

- [ ] **Step 9: Run `npm run test:nuxt` — FAIL** (components missing).

- [ ] **Step 10: Create the primitives.**

`app/components/BaseButton.vue`:
```vue
<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

/**
 * The mockup's `.btn`. Navigation renders as a real link — it works without
 * JavaScript and opens in a new tab — and everything else as a button.
 */
const props = withDefaults(defineProps<{
  to?: RouteLocationRaw
  variant?: 'default' | 'primary' | 'ghost'
  block?: boolean
  type?: 'button' | 'submit'
}>(), { to: undefined, variant: 'default', block: false, type: 'button' })

const classes = computed(() => ['btn', {
  'btn--primary': props.variant === 'primary',
  'btn--ghost': props.variant === 'ghost',
  'btn--block': props.block,
}])
</script>

<template>
  <NuxtLink v-if="to !== undefined" :to="to" :class="classes"><slot /></NuxtLink>
  <button v-else :type="type" :class="classes"><slot /></button>
</template>

<style scoped>
.btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);min-height:44px;padding:0 var(--space-4);border:1px solid var(--color-hairline);border-radius:var(--radius-input);background:var(--color-surface);color:var(--color-ink);font:600 var(--text-sm)/1 var(--font-ui);text-decoration:none;cursor:pointer;transition:background 140ms ease-out,border-color 140ms ease-out}
.btn:hover{border-color:var(--color-ink)}
.btn--primary{background:var(--color-action);border-color:var(--color-action);color:var(--color-surface)}
.btn--primary:hover{background:#A6350A;border-color:#A6350A}
.btn--ghost{background:transparent;border-color:transparent;color:var(--color-action)}
.btn--block{display:flex;width:100%}
</style>
```

`app/components/BaseChip.vue`:
```vue
<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

/**
 * The mockup's `.chip`. A toggle announces its state with aria-pressed; a
 * chip that only displays a value (amenities on a listing) renders as a span.
 */
const props = withDefaults(defineProps<{
  active?: boolean
  to?: RouteLocationRaw
  toggle?: boolean
  as?: 'button' | 'span'
}>(), { active: false, to: undefined, toggle: false, as: 'button' })

const classes = computed(() => ['chip', { 'chip--on': props.active }])
</script>

<template>
  <NuxtLink v-if="to !== undefined" :to="to" :class="classes"><slot /></NuxtLink>
  <span v-else-if="as === 'span'" :class="classes"><slot /></span>
  <button v-else type="button" :class="classes" :aria-pressed="toggle ? String(active) : undefined"><slot /></button>
</template>

<style scoped>
.chip{display:inline-flex;align-items:center;gap:var(--space-2);min-height:44px;padding:0 var(--space-3);border:1px solid var(--color-hairline);border-radius:var(--radius-chip);background:var(--color-surface);color:var(--color-muted);font:inherit;font-size:var(--text-sm);white-space:nowrap;text-decoration:none}
button.chip,a.chip{cursor:pointer}
.chip--on{background:var(--color-ink);border-color:var(--color-ink);color:var(--color-surface)}
</style>
```

`app/components/BaseCard.vue`:
```vue
<script setup lang="ts">
/** The mockup's `.card`: a surface with a hairline — structure, not a shadow. */
withDefaults(defineProps<{ as?: string }>(), { as: 'div' })
</script>

<template>
  <component :is="as" class="card"><slot /></component>
</template>

<style scoped>
.card{background:var(--color-surface);border:1px solid var(--color-hairline);border-radius:var(--radius-card);overflow:hidden}
</style>
```

`app/components/SegmentedControl.vue`:
```vue
<script setup lang="ts">
/**
 * Renting and buying are peers, so both stay visible (Phase A). Built on
 * native radios: arrow keys move between options and a GET form submits the
 * value with no JavaScript.
 */
const model = defineModel<string>({ required: true })

defineProps<{
  name: string
  legend: string
  options: Array<{ value: string, label: string }>
}>()
</script>

<template>
  <fieldset class="segmented">
    <legend class="visually-hidden">{{ legend }}</legend>
    <label v-for="option in options" :key="option.value" :class="{ 'is-on': model === option.value }">
      <input v-model="model" type="radio" :name="name" :value="option.value" class="visually-hidden">
      {{ option.label }}
    </label>
  </fieldset>
</template>

<style scoped>
.segmented{display:inline-flex;flex:none;margin:0;padding:0;min-inline-size:0;border:1px solid var(--color-border-control);border-radius:var(--radius-input);overflow:hidden;background:var(--color-surface)}
.segmented label{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 var(--space-4);font-size:var(--text-sm);color:var(--color-muted);white-space:nowrap;cursor:pointer}
.segmented label.is-on{background:var(--color-ink);color:var(--color-surface);font-weight:600}
.segmented label:has(input:focus-visible){outline:2px solid var(--color-action);outline-offset:-2px}
</style>
```

- [ ] **Step 11: Run `npm run test:nuxt` and `npx vitest run --project unit test/unit/tokens.test.ts` — PASS.** Then prove the CSS reaches production (the skill's rule: a green build proves nothing):

```bash
npm run build > /tmp/build.log 2>&1; echo "exit=$?"
CSS=$(ls .output/public/_nuxt/*.css | head -1); head -c 60 "$CSS"; echo
grep -c -- '--color-trust:#0f766e\|--color-trust: #0F766E\|--color-trust:#0F766E' "$CSS"
grep -o '/fonts/[a-z-]*\.woff2' "$CSS" | sort -u
grep -c 'fonts.googleapis\|fonts.gstatic' "$CSS"
```
Expected: the CSS starts with `/*! tailwindcss v4`; the trust token is present (≥ 1); four font paths; zero Google references.

- [ ] **Step 12: Commit**

```bash
git add app public/fonts nuxt.config.ts test
git commit -m "feat(design): tokens, self-hosted fonts and the button, chip, card and segmented primitives

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: The search model (`shared/utils/search-query.ts`)

The single module every request, URL and fixture key flows through.

**Files:**
- Create: `shared/types/api.ts`, `shared/utils/search-query.ts`
- Test: `test/unit/search-query.test.ts`

**Interfaces:**
- Produces (all exported from `shared/utils/search-query.ts`): types `SearchQuery`, `SortField`, `SortDirection`, `RelaxationKind`, `Relaxation`; constants `MAX_PER_PAGE=50`, `FEED_PER_PAGE=24`, `HOME_PER_PAGE=8`, `COUNT_PER_PAGE=1`; functions `isUuid(v): boolean`, `parseSearchQuery(raw: Record<string, unknown>): SearchQuery`, `compactQuery(q): SearchQuery`, `toApiQuery(q): string`, `toMapQuery(q): SearchQuery`, `toRouteQuery(q): Record<string, string | string[]>`, `toFetchQuery(q): Record<string, string | string[]>`, `countQuery(q): SearchQuery`, `activeFilterCount(q): number`, `relaxationsOf(q): Relaxation[]`, `widenPrice(n): number`, `findLocation(tree, id)`, `nearestSiblings(tree, id, limit?): LocationNode[]`, `neighbourhoods(tree): LocationNode[]`, `topNeighbourhoods(tree, limit?): LocationNode[]`, object `fixtureKeys` with `listings(q)`, `map(q)`, `listing(id)`, `tree`, `propertyTypes`, `amenities`.
- **Constraint:** this file has **no value imports** (only `import type`) and uses only erasable TypeScript syntax — `scripts/capture-fixtures.mjs` runs it directly under Node's type stripping.

- [ ] **Step 1: Create `shared/types/api.ts`**

```ts
/**
 * The public API's wire format (`/api/v1`), as captured in `fixtures/`. Field
 * names follow the Laravel resources exactly; only fields a screen reads are
 * typed. These describe JSON, not a client model.
 */
export type MarketType = 'rent' | 'sale'

export interface Media {
  id: string
  type: 'image' | 'video'
  /** Null once an image is processed; a raw storage path otherwise (drim-home#178). */
  url: string | null
  mime_type: string
  size: number
  alt_text: string | null
  is_primary: boolean
  order: number
  /** `"{width}.{format}"` → URL; arrives as `[]` when empty (drim-home#192). */
  variants: Record<string, string> | []
  width: number | null
  height: number | null
}

export interface Currency { iso_code: string, symbol: string, decimal_places: number }
export interface Country { iso_code: string, name: string }
export interface PropertyType { id: string, name: string, description: string | null }
export interface Amenity { id: string, name: string }
export interface AmenityCategory { id: string, name: string, amenities: Amenity[] }

export interface ListingLocation {
  id: string
  type: 'country' | 'city' | 'neighborhood'
  type_label: string
  name: string
  lat: string | null
  /** `long` here; `lng` on the tree and the map (drim-home#188). */
  long: string | null
}

export interface PublicProfile {
  id: string
  agency_name: string | null
  bio: string | null
  avatar: Media | null
}

export interface PublicUser {
  id: string
  first_name: string
  last_name: string
  profile?: PublicProfile
  /** Present when eager-loaded; null for an agent with no score yet. */
  trust?: { score: string } | null
  created_at: string
}

export interface Property {
  id: string
  title: string
  description: string | null
  bedrooms: number
  bathrooms: number
  toilets: number
  size: string | null
  is_furnished: boolean
  property_type: PropertyType
  location: ListingLocation
  amenities?: Amenity[]
  /** Feed: at most three images, cover first. Detail: every image and video. */
  media: Media[]
  media_count?: number
  created_at: string
  updated_at: string
}

export interface Listing {
  id: string
  type: MarketType
  type_label: string
  price: string
  currency: Currency
  country: Country
  visit_fee: string | null
  status: string
  status_label: string
  available_from: string | null
  property: Property
  user: PublicUser
  created_at: string
  updated_at: string
}

export interface PageMeta {
  current_page: number
  from: number | null
  last_page: number
  path: string
  per_page: number
  to: number | null
  total: number
}

export interface ListingPage { data: Listing[], meta: PageMeta }
export interface ListingResponse { data: Listing }

export interface MapPin {
  id: string
  lat: string
  lng: string
  price: string
  currency: string
  type: MarketType
  title: string
  bedrooms: number
  is_furnished: boolean
  property_type: string
  /** English-formatted; the client formats pins itself (drim-home#187). */
  price_label: string
  image: Media | null
}

export interface MapResponse { data: MapPin[], meta: { total: number, bounds_limited: boolean } }

export interface LocationNode {
  id: string
  name: string
  type: 'country' | 'city' | 'neighborhood'
  lat: string | null
  lng: string | null
  listing_count: number
  children: LocationNode[]
}

export interface DataEnvelope<T> { data: T }
```

- [ ] **Step 2: Write the failing tests** — `test/unit/search-query.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import type { LocationNode } from '../../shared/types/api'
import {
  activeFilterCount, countQuery, fixtureKeys, nearestSiblings, parseSearchQuery, relaxationsOf,
  toApiQuery, toFetchQuery, toMapQuery, toRouteQuery, topNeighbourhoods, widenPrice,
} from '../../shared/utils/search-query'

const A = '1ceb380f-f9f6-44cd-ab3e-e0b525a903da'
const B = '0ce78c3a-e2dc-4b1e-ae72-4c727ce1f570'
const C = 'f9d12892-d2f3-443f-8d01-c767841e65a4'

describe('parseSearchQuery', () => {
  it('defaults to renting and drops everything it cannot trust', () => {
    expect(parseSearchQuery({
      type: 'foo', min_bedrooms: '-1', page: 'abc', amenity_ids: 'nope', location_id: 'x', min_price: '1e9', per_page: '500',
    })).toEqual({ type: 'rent' })
  })

  it('keeps every valid filter, normalised', () => {
    expect(parseSearchQuery({
      type: 'sale', location_id: A, property_type_id: B, min_price: '1000', max_price: '5000',
      min_bedrooms: '2', max_bedrooms: '3', is_furnished: '1', amenity_ids: [C, C], sort_by: 'price', page: '2', per_page: '24',
    })).toEqual({
      type: 'sale', location_id: A, property_type_id: B, min_price: 1000, max_price: 5000, min_bedrooms: 2,
      max_bedrooms: 3, is_furnished: true, amenity_ids: [C], sort_by: 'price', sort_direction: 'desc', page: 2, per_page: 24,
    })
  })

  it('drops an upper bound below its lower bound instead of sending a query the API rejects', () => {
    expect(parseSearchQuery({ min_price: '5000', max_price: '1000', min_bedrooms: '3', max_bedrooms: '1' }))
      .toEqual({ type: 'rent', min_price: 5000, min_bedrooms: 3 })
  })

  it('treats the default sort and page 1 as absent, so equal searches share one key', () => {
    expect(parseSearchQuery({ sort_by: 'created_at', sort_direction: 'desc', page: '1' })).toEqual({ type: 'rent' })
  })

  it('accepts Laravel’s bracketed array key', () => {
    expect(parseSearchQuery({ 'amenity_ids[]': [C] }).amenity_ids).toEqual([C])
  })

  it('keeps zero bounds and an explicit "not furnished"', () => {
    expect(parseSearchQuery({ min_bedrooms: '0', max_bedrooms: '0', is_furnished: '0' }))
      .toEqual({ type: 'rent', min_bedrooms: 0, max_bedrooms: 0, is_furnished: false })
  })
})

describe('serialisations', () => {
  const query = parseSearchQuery({ type: 'rent', location_id: A, amenity_ids: [C], is_furnished: '1', max_price: '60000', per_page: '24' })

  it('writes the canonical API query with sorted keys and Laravel array syntax', () => {
    expect(toApiQuery(query)).toBe(`amenity_ids[]=${C}&is_furnished=1&location_id=${A}&max_price=60000&per_page=24&type=rent`)
  })

  it('round-trips through the server-route query without changing the fixture key', () => {
    expect(toApiQuery(parseSearchQuery(toFetchQuery(query)))).toBe(toApiQuery(query))
  })

  it('keeps per_page out of the page URL but in the server-route query', () => {
    expect(toRouteQuery(query)).not.toHaveProperty('per_page')
    expect(toFetchQuery(query).per_page).toBe('24')
  })

  it('sends the map only the filters its endpoint accepts', () => {
    expect(toMapQuery({ ...query, max_bedrooms: 2, min_bedrooms: 1, sort_by: 'price', sort_direction: 'asc', page: 3 }))
      .toEqual({ type: 'rent', amenity_ids: [C], is_furnished: true, max_price: 60000, min_bedrooms: 1 })
  })

  it('names fixtures by the same canonical query', () => {
    expect(fixtureKeys.listings(query)).toBe(`listings?${toApiQuery(query)}`)
    expect(fixtureKeys.map(query)).toBe(`listings/map?amenity_ids[]=${C}&is_furnished=1&max_price=60000&type=rent`)
    expect(fixtureKeys.listing(A)).toBe(`listings/${A}`)
  })
})

describe('counts and relaxations', () => {
  const empty = parseSearchQuery({ type: 'rent', location_id: A, min_bedrooms: '2', max_bedrooms: '2', is_furnished: '1', max_price: '60000', sort_by: 'price', page: '3' })

  it('turns a search into a one-row count query with no sort or page', () => {
    expect(countQuery(empty)).toEqual({ type: 'rent', location_id: A, min_bedrooms: 2, max_bedrooms: 2, is_furnished: true, max_price: 60000, per_page: 1 })
  })

  it('counts each filter group once, and each amenity on its own', () => {
    expect(activeFilterCount(empty)).toBe(3)
    expect(activeFilterCount({ type: 'rent', property_type_id: B, min_bedrooms: 1, max_bedrooms: 1 })).toBe(2)
    expect(activeFilterCount({ type: 'rent', amenity_ids: [B, C] })).toBe(2)
  })

  it('offers each one-criterion-looser search, widening the price rather than dropping it', () => {
    expect(relaxationsOf(empty).map(r => [r.kind, toApiQuery(r.query)])).toEqual([
      ['bedrooms', `is_furnished=1&location_id=${A}&max_price=60000&per_page=1&type=rent`],
      ['furnished', `location_id=${A}&max_bedrooms=2&max_price=60000&min_bedrooms=2&per_page=1&type=rent`],
      ['price', `is_furnished=1&location_id=${A}&max_bedrooms=2&max_price=90000&min_bedrooms=2&per_page=1&type=rent`],
    ])
  })

  it('widens a price by half, to two significant figures', () => {
    expect([60_000, 100_000, 250_000, 18_500_000].map(widenPrice)).toEqual([90_000, 150_000, 380_000, 28_000_000])
  })
})

describe('the location tree', () => {
  const hood = (name: string, lat: string, lng: string, count: number): LocationNode =>
    ({ id: name, name, type: 'neighborhood', lat, lng, listing_count: count, children: [] })
  const tree: LocationNode[] = [{
    id: 'cm', name: 'Cameroon', type: 'country', lat: null, lng: null, listing_count: 9, children: [{
      id: 'dla', name: 'Douala', type: 'city', lat: '4.05', lng: '9.76', listing_count: 9, children: [
        hood('Bonapriso', '4.0208', '9.6964', 500), hood('Bonanjo', '4.0282', '9.6897', 500),
        hood('New Bell', '4.0321', '9.7160', 220), hood('Akwa', '4.0435', '9.6966', 1500),
        hood('Deido', '4.0583', '9.7053', 500), hood('Kotto', '4.0592', '9.7530', 224), hood('Makepe', '4.0672', '9.7341', 224),
      ],
    }],
  }]

  it('finds the nearest sibling neighbourhoods, nearest first', () => {
    expect(nearestSiblings(tree, 'Bonapriso', 3).map(n => n.name)).toEqual(['Bonanjo', 'New Bell', 'Akwa'])
  })

  it('returns no siblings for an unknown location', () => {
    expect(nearestSiblings(tree, 'nowhere')).toEqual([])
  })

  it('ranks the home page’s neighbourhoods by listings, then by name', () => {
    expect(topNeighbourhoods(tree, 6).map(n => n.name)).toEqual(['Akwa', 'Bonanjo', 'Bonapriso', 'Deido', 'Kotto', 'Makepe'])
  })
})
```

- [ ] **Step 3: Run `npm run test:unit` — FAIL** (module missing).

- [ ] **Step 4: Create `shared/utils/search-query.ts`**

```ts
import type { LocationNode, MarketType } from '../types/api'

/**
 * The public search, normalised. One object drives three serialisations that
 * must never drift apart:
 *
 * - the page URL (`toRouteQuery`) — shareable, bookmarkable, server-renderable;
 * - the request to our own server routes (`toFetchQuery`);
 * - the canonical Laravel query (`toApiQuery`), which is also the key a fixture
 *   is captured under and looked up by.
 *
 * Keep this file free of value imports: scripts/capture-fixtures.mjs runs it
 * directly under Node's type stripping, outside Nuxt.
 */
export interface SearchQuery {
  type: MarketType
  location_id?: string
  property_type_id?: string
  min_price?: number
  max_price?: number
  min_bedrooms?: number
  max_bedrooms?: number
  is_furnished?: boolean
  amenity_ids?: string[]
  sort_by?: SortField
  sort_direction?: SortDirection
  page?: number
  per_page?: number
}

export type SortField = 'created_at' | 'price' | 'available_from'
export type SortDirection = 'asc' | 'desc'

/** The API's ceiling: `SearchListingRequest` validates `per_page` as max 50. */
export const MAX_PER_PAGE = 50
export const FEED_PER_PAGE = 24
export const HOME_PER_PAGE = 8
export const COUNT_PER_PAGE = 1

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SORT_FIELDS: readonly string[] = ['created_at', 'price', 'available_from']
const SORT_DIRECTIONS: readonly string[] = ['asc', 'desc']
const KEY_ORDER = [
  'is_furnished', 'location_id', 'max_bedrooms', 'max_price', 'min_bedrooms', 'min_price',
  'page', 'per_page', 'property_type_id', 'sort_by', 'sort_direction', 'type',
] as const

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value)
}

function firstString(value: unknown): string | undefined {
  const candidate = Array.isArray(value) ? value[0] : value
  return typeof candidate === 'string' && candidate !== '' ? candidate : undefined
}

function strings(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string')
  }
  return typeof value === 'string' ? [value] : []
}

function wholeNumber(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): number | undefined {
  const raw = firstString(value)
  if (raw === undefined || !/^\d+$/.test(raw)) {
    return undefined
  }
  const parsed = Number(raw)
  return parsed >= min && parsed <= max ? parsed : undefined
}

function amount(value: unknown): number | undefined {
  const raw = firstString(value)
  return raw !== undefined && /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : undefined
}

function flag(value: unknown): boolean | undefined {
  const raw = firstString(value)
  if (raw === '1' || raw === 'true') {
    return true
  }
  if (raw === '0' || raw === 'false') {
    return false
  }
  return undefined
}

/** Removes undefined fields, an empty amenity list, the default sort and page 1. */
export function compactQuery(query: SearchQuery): SearchQuery {
  const out: SearchQuery = { type: query.type }
  for (const key of KEY_ORDER) {
    const value = query[key]
    if (value !== undefined && key !== 'type') {
      Object.assign(out, { [key]: value })
    }
  }
  if (query.amenity_ids !== undefined && query.amenity_ids.length > 0) {
    out.amenity_ids = [...new Set(query.amenity_ids)].sort()
  }
  if (out.sort_by === undefined) {
    delete out.sort_direction
  } else {
    out.sort_direction ??= 'desc'
    if (out.sort_by === 'created_at' && out.sort_direction === 'desc') {
      delete out.sort_by
      delete out.sort_direction
    }
  }
  if (out.page === 1) {
    delete out.page
  }
  return out
}

/** Reads a search from any untrusted record — a URL query, a form, a request. Never throws. */
export function parseSearchQuery(raw: Record<string, unknown>): SearchQuery {
  const query: SearchQuery = { type: firstString(raw.type) === 'sale' ? 'sale' : 'rent' }

  const location = firstString(raw.location_id)
  if (isUuid(location)) {
    query.location_id = location
  }
  const propertyType = firstString(raw.property_type_id)
  if (isUuid(propertyType)) {
    query.property_type_id = propertyType
  }

  query.min_price = amount(raw.min_price)
  query.max_price = amount(raw.max_price)
  if (query.min_price !== undefined && query.max_price !== undefined && query.max_price < query.min_price) {
    query.max_price = undefined
  }

  query.min_bedrooms = wholeNumber(raw.min_bedrooms, 0)
  query.max_bedrooms = wholeNumber(raw.max_bedrooms, 0)
  if (query.min_bedrooms !== undefined && query.max_bedrooms !== undefined && query.max_bedrooms < query.min_bedrooms) {
    query.max_bedrooms = undefined
  }

  query.is_furnished = flag(raw.is_furnished)
  query.amenity_ids = strings(raw.amenity_ids ?? raw['amenity_ids[]']).filter(isUuid)

  const sortBy = firstString(raw.sort_by)
  if (sortBy !== undefined && SORT_FIELDS.includes(sortBy)) {
    query.sort_by = sortBy as SortField
    const direction = firstString(raw.sort_direction)
    query.sort_direction = direction !== undefined && SORT_DIRECTIONS.includes(direction) ? direction as SortDirection : 'desc'
  }

  query.page = wholeNumber(raw.page, 1)
  query.per_page = wholeNumber(raw.per_page, 1, MAX_PER_PAGE)

  return compactQuery(query)
}

function scalar(value: string | number | boolean): string {
  return typeof value === 'boolean' ? (value ? '1' : '0') : String(value)
}

/**
 * The canonical Laravel query: keys alphabetical, defaults dropped, arrays in
 * Laravel's `key[]=` form. Laravel ignores parameter order; a fixture key does not.
 */
export function toApiQuery(query: SearchQuery): string {
  const canonical = compactQuery(query)
  const pairs: string[] = (canonical.amenity_ids ?? []).map(id => `amenity_ids[]=${encodeURIComponent(id)}`)
  for (const key of KEY_ORDER) {
    const value = canonical[key]
    if (value !== undefined) {
      pairs.push(`${key}=${encodeURIComponent(scalar(value))}`)
    }
  }
  return pairs.join('&')
}

/**
 * `/listings/map` takes fewer filters than the feed: no location (the viewport
 * bounds it), no `max_bedrooms` (drim-home#164), no sort and no paging.
 */
export function toMapQuery(query: SearchQuery): SearchQuery {
  return compactQuery({
    type: query.type,
    property_type_id: query.property_type_id,
    min_price: query.min_price,
    max_price: query.max_price,
    min_bedrooms: query.min_bedrooms,
    is_furnished: query.is_furnished,
    amenity_ids: query.amenity_ids,
  })
}

function toRecord(query: SearchQuery, withPerPage: boolean): Record<string, string | string[]> {
  const canonical = compactQuery(query)
  const out: Record<string, string | string[]> = {}
  for (const key of KEY_ORDER) {
    const value = canonical[key]
    if (value !== undefined && (withPerPage || key !== 'per_page')) {
      out[key] = scalar(value)
    }
  }
  if (canonical.amenity_ids !== undefined) {
    out.amenity_ids = canonical.amenity_ids
  }
  return out
}

/** For `/recherche?…` links and `navigateTo`. Page size is not part of a shareable URL. */
export function toRouteQuery(query: SearchQuery): Record<string, string | string[]> {
  return toRecord(query, false)
}

/** For requests to our own `/api/*` routes. */
export function toFetchQuery(query: SearchQuery): Record<string, string | string[]> {
  return toRecord(query, true)
}

/** The same search as a one-row request: only `meta.total` is read. */
export function countQuery(query: SearchQuery): SearchQuery {
  return compactQuery({ ...query, sort_by: undefined, sort_direction: undefined, page: undefined, per_page: COUNT_PER_PAGE })
}

export const fixtureKeys = {
  listings: (query: SearchQuery): string => `listings?${toApiQuery(query)}`,
  map: (query: SearchQuery): string => `listings/map?${toApiQuery(toMapQuery(query))}`,
  listing: (id: string): string => `listings/${id}`,
  tree: 'locations/tree',
  propertyTypes: 'property-types',
  amenities: 'amenities',
} as const

/** The filter-sheet badge: one per group, one per amenity. Location, type and sort are not filters here. */
export function activeFilterCount(query: SearchQuery): number {
  const groups = [
    query.property_type_id !== undefined,
    query.min_price !== undefined || query.max_price !== undefined,
    query.min_bedrooms !== undefined || query.max_bedrooms !== undefined,
    query.is_furnished !== undefined,
  ]
  return groups.filter(Boolean).length + (query.amenity_ids?.length ?? 0)
}

export type RelaxationKind = 'property_type' | 'bedrooms' | 'furnished' | 'price' | 'amenity'

export interface Relaxation {
  kind: RelaxationKind
  amenityId?: string
  query: SearchQuery
}

/** Half again, rounded to two significant figures: 60 000 → 90 000, 250 000 → 380 000. */
export function widenPrice(price: number): number {
  const target = price * 1.5
  const step = 10 ** Math.max(0, Math.floor(Math.log10(target)) - 1)
  return Math.round(target / step) * step
}

/**
 * Each search exactly one criterion looser, as count queries — what the empty
 * state offers under "Retirez un critère". Location is not relaxed here:
 * neighbouring areas are offered separately.
 */
export function relaxationsOf(query: SearchQuery): Relaxation[] {
  const base = countQuery(query)
  const out: Relaxation[] = []
  if (query.property_type_id !== undefined) {
    out.push({ kind: 'property_type', query: compactQuery({ ...base, property_type_id: undefined }) })
  }
  if (query.min_bedrooms !== undefined || query.max_bedrooms !== undefined) {
    out.push({ kind: 'bedrooms', query: compactQuery({ ...base, min_bedrooms: undefined, max_bedrooms: undefined }) })
  }
  if (query.is_furnished !== undefined) {
    out.push({ kind: 'furnished', query: compactQuery({ ...base, is_furnished: undefined }) })
  }
  if (query.max_price !== undefined) {
    out.push({ kind: 'price', query: compactQuery({ ...base, max_price: widenPrice(query.max_price) }) })
  } else if (query.min_price !== undefined) {
    out.push({ kind: 'price', query: compactQuery({ ...base, min_price: undefined }) })
  }
  for (const id of query.amenity_ids ?? []) {
    out.push({ kind: 'amenity', amenityId: id, query: compactQuery({ ...base, amenity_ids: query.amenity_ids?.filter(other => other !== id) }) })
  }
  return out
}

export function findLocation(tree: LocationNode[], id: string, parent: LocationNode | null = null): { node: LocationNode, parent: LocationNode | null } | null {
  for (const node of tree) {
    if (node.id === id) {
      return { node, parent }
    }
    const found = findLocation(node.children, id, node)
    if (found !== null) {
      return found
    }
  }
  return null
}

function distanceKm(a: LocationNode, b: LocationNode): number {
  const rad = (degrees: number) => degrees * Math.PI / 180
  const [lat1, lng1, lat2, lng2] = [a.lat, a.lng, b.lat, b.lng].map(value => rad(Number(value)))
  const h = Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lng2 - lng1) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/** The sibling neighbourhoods closest to this one, nearest first (ties by name). */
export function nearestSiblings(tree: LocationNode[], id: string, limit = 3): LocationNode[] {
  const found = findLocation(tree, id)
  if (found === null || found.parent === null || found.node.lat === null || found.node.lng === null) {
    return []
  }
  const origin = found.node
  return found.parent.children
    .filter(node => node.id !== id && node.lat !== null && node.lng !== null)
    .map(node => ({ node, distance: distanceKm(origin, node) }))
    .sort((a, b) => a.distance - b.distance || a.node.name.localeCompare(b.node.name, 'fr'))
    .slice(0, limit)
    .map(entry => entry.node)
}

export function neighbourhoods(tree: LocationNode[]): LocationNode[] {
  return tree.flatMap(node => node.type === 'neighborhood' ? [node] : neighbourhoods(node.children))
}

/** The home page's neighbourhood chips: most listings first, then by name. */
export function topNeighbourhoods(tree: LocationNode[], limit = 6): LocationNode[] {
  return neighbourhoods(tree)
    .sort((a, b) => b.listing_count - a.listing_count || a.name.localeCompare(b.name, 'fr'))
    .slice(0, limit)
}
```

- [ ] **Step 5: Run `npm run test:unit` — PASS.** Prove two of them: (a) change `KEY_ORDER` to put `type` first and watch the canonical-query test fail; (b) remove the `out.page === 1` block and watch the default-sort/page test fail. Restore both.

- [ ] **Step 6: Prove Node can run it outside Nuxt** (the capture script depends on this):

```bash
node -e "import('./shared/utils/search-query.ts').then(m => console.log(m.toApiQuery({ type: 'rent', per_page: 1 })))"
```
Expected: `per_page=1&type=rent`.

- [ ] **Step 7: Commit**

```bash
git add shared test/unit/search-query.test.ts
git commit -m "feat(search): one search model for page URLs, server routes and fixture keys

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Formatting, French labels, media sources, the tile ladder

**Files:**
- Create: `shared/utils/format.ts`, `shared/utils/labels.ts`, `shared/utils/media.ts`, `app/utils/tile-ladder.ts`
- Test: `test/unit/format.test.ts`, `test/unit/labels.test.ts`, `test/unit/media.test.ts`, `test/unit/tile-ladder.test.ts`

**Interfaces:**
- Consumes: `SearchQuery`, `Relaxation` (Task 4); API types (Task 4).
- Produces: `formatAmount(v)`, `formatPrice(v, type, symbol?) → { amount, unit }`, `formatPinPrice(v)`, `trustValue(score)`, `formatArea(size)`, `plural(n, one, many)`, `formatCount(n, one, many)`; `NameIndex`, `buildNameIndex(tree, types, amenities)`, `listingSummary(listing)`, `bedroomsLabel(min?, max?)`, `priceLabel(q, symbol?)`, `priceChipLabel(q)`, `criteriaOf(q, names)`, `describeSearch(q, names)`, `relaxationLabel(r, q, names)`, `resultHeading(total, type)`, `availabilityLabel(availableFrom, now)`, `agentDisplayName(user)`, `photoCountLabel(n)`, `SORT_CHOICES`, `sortLabel(q)`; `ImageSources`, `imageSources(media)`, `imagesOf(media[])`; `TileVariant`, `tileVariant(count)`.

- [ ] **Step 1: Write the failing tests.**

`test/unit/format.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { formatAmount, formatArea, formatPinPrice, formatPrice, trustValue } from '../../shared/utils/format'

const NNBSP = '\u202F' // French thousands separator

describe('prices', () => {
  it('attaches /mois to rent and never to sale', () => {
    expect(formatPrice('120000.00', 'rent')).toEqual({ amount: `120${NNBSP}000`, unit: 'FCFA/mois' })
    expect(formatPrice('45000000.00', 'sale')).toEqual({ amount: `45${NNBSP}000${NNBSP}000`, unit: 'FCFA' })
  })

  it('formats map pins the French way', () => {
    expect(['120000', '95000', '18500000', '15000000', '1500', '950', '999999'].map(formatPinPrice))
      .toEqual(['120k', '95k', '18,5M', '15M', '1,5k', '950', '1M'])
  })

  it('groups thousands with a narrow no-break space', () => {
    expect(formatAmount(4285)).toBe(`4${NNBSP}285`)
  })
})

describe('trust and area', () => {
  it('shows trust as a whole number and nothing when there is no score', () => {
    expect([trustValue('61.37'), trustValue('92.50'), trustValue(null), trustValue(undefined), trustValue('abc')])
      .toEqual([61, 93, null, null, null])
  })

  it('shows area in whole square metres', () => {
    expect([formatArea('157.18'), formatArea(null), formatArea('0')]).toEqual(['157 m²', null, null])
  })
})
```

`test/unit/labels.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import type { Listing } from '../../shared/types/api'
import {
  availabilityLabel, bedroomsLabel, buildNameIndex, describeSearch, listingSummary, priceChipLabel,
  relaxationLabel, resultHeading, sortLabel,
} from '../../shared/utils/labels'
import { relaxationsOf, type SearchQuery } from '../../shared/utils/search-query'

const names = buildNameIndex(
  [{ id: 'dla', name: 'Douala', type: 'city', lat: null, lng: null, listing_count: 1, children: [
    { id: 'bonapriso', name: 'Bonapriso', type: 'neighborhood', lat: '4.02', lng: '9.69', listing_count: 1, children: [] },
  ] }],
  [{ id: 'apt', name: 'Apartment', description: null }],
  [{ id: 'cat', name: 'Luxury', amenities: [{ id: 'park', name: 'Parking' }] }],
)

describe('bedrooms', () => {
  it('reads like a person would say it', () => {
    expect([bedroomsLabel(0, 0), bedroomsLabel(1, 1), bedroomsLabel(2, 2), bedroomsLabel(4), bedroomsLabel(undefined, 2), bedroomsLabel(1, 3), bedroomsLabel()])
      .toEqual(['studio', '1 chambre', '2 chambres', 'au moins 4 chambres', 'jusqu’à 2 chambres', '1 à 3 chambres', null])
  })
})

describe('the empty state', () => {
  const empty: SearchQuery = { type: 'rent', location_id: 'bonapriso', min_bedrooms: 2, max_bedrooms: 2, is_furnished: true, max_price: 60000 }

  it('restates the search and counts its criteria in words', () => {
    expect(describeSearch(empty, names)).toBe(
      'Vous cherchez : 2 chambres · meublé · Bonapriso · moins de 60\u202F000 FCFA par mois. '
      + 'Aucune annonce ne réunit ces quatre critères aujourd’hui.',
    )
  })

  it('names each relaxation', () => {
    expect(relaxationsOf(empty).map(r => relaxationLabel(r, empty, names)))
      // Guillemets carry no-break spaces so they never wrap away from their words.
      .toEqual(['Sans «\u00A02 chambres\u00A0»', 'Sans «\u00A0meublé\u00A0»', 'Jusqu’à 90\u202F000 FCFA'])
  })
})

describe('headings and chips', () => {
  it('counts rentals as logements and sales as biens à vendre', () => {
    expect([resultHeading(1, 'rent'), resultHeading(4285, 'rent'), resultHeading(715, 'sale'), resultHeading(0, 'sale')])
      .toEqual(['1 logement', '4\u202F285 logements', '715 biens à vendre', '0 bien à vendre'])
  })

  it('summarises a price filter on its chip', () => {
    expect([priceChipLabel({ type: 'rent', max_price: 100000 }), priceChipLabel({ type: 'rent', min_price: 50000, max_price: 150000 }), priceChipLabel({ type: 'rent' })])
      .toEqual(['Moins de 100\u202F000', '50\u202F000 – 150\u202F000', 'Prix'])
  })

  it('names the sort', () => {
    expect([sortLabel({ type: 'rent' }), sortLabel({ type: 'rent', sort_by: 'price', sort_direction: 'asc' })]).toEqual(['Plus récentes', 'Prix croissant'])
  })
})

describe('listings', () => {
  const listing = {
    property: { bedrooms: 2, size: '60.00', location: { name: 'Makepe' }, property_type: { name: 'Apartment' } },
  } as unknown as Listing

  it('summarises a tile in one line', () => {
    expect(listingSummary(listing)).toBe('2 chambres · 60 m² · Makepe')
    expect(listingSummary({ property: { ...listing.property, bedrooms: 0, property_type: { name: 'Studio' } } } as unknown as Listing))
      .toBe('Studio · 60 m² · Makepe')
  })

  it('states availability in the Douala calendar', () => {
    const now = new Date('2026-10-10T09:00:00Z')
    expect([availabilityLabel(null, now), availabilityLabel('2026-10-01', now), availabilityLabel('2026-11-12', now)])
      .toEqual(['Disponible immédiatement', 'Disponible immédiatement', 'Disponible à partir du 12 novembre 2026'])
  })
})
```

`test/unit/media.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import type { Media } from '../../shared/types/api'
import { imageSources } from '../../shared/utils/media'

const media = (variants: Media['variants'], type: Media['type'] = 'image'): Media => ({
  id: 'm', type, url: null, mime_type: 'image/jpeg', size: 1, alt_text: 'Séjour', is_primary: true, order: 0, variants, width: 1600, height: 1200,
})

describe('imageSources', () => {
  it('builds width-ordered srcsets per format', () => {
    expect(imageSources(media({ '1600.webp': '/w/1600.webp', '400.webp': '/w/400.webp', '800.jpg': '/j/800.jpg', '400.jpg': '/j/400.jpg' }))).toEqual({
      webp: '/w/400.webp 400w, /w/1600.webp 1600w',
      fallback: '/j/400.jpg 400w, /j/800.jpg 800w',
      src: '/j/800.jpg',
    })
  })

  it('returns nothing for an empty variants array, a video or a missing photo', () => {
    expect([imageSources(media([])), imageSources(media({}, 'video')), imageSources(null)]).toEqual([null, null, null])
  })
})
```

`test/unit/tile-ladder.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { tileVariant } from '../../app/utils/tile-ladder'

describe('the tile ladder (Phase A decision D5)', () => {
  it('is standard up to five photos, tall from six, and adds a strip from ten', () => {
    expect([0, 1, 3, 5, 6, 9, 10, 12].map(tileVariant))
      .toEqual(['standard', 'standard', 'standard', 'standard', 'tall', 'tall', 'strip', 'strip'])
  })
})
```

- [ ] **Step 2: Run `npm run test:unit` — FAIL** (modules missing).

- [ ] **Step 3: Implement.**

`shared/utils/format.ts`:
```ts
import type { MarketType } from '../types/api'

const amountFormatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const decimalFormatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })

/** "120 000", grouped with the narrow no-break space French typography uses. */
export function formatAmount(value: number | string): string {
  return amountFormatter.format(Number(value))
}

export interface FormattedPrice { amount: string, unit: string }

/**
 * The ONLY place a price unit is decided. One tile component renders both
 * markets, so this is the one place `/mois` could wrongly reach a sale price.
 */
export function formatPrice(value: number | string, type: MarketType, symbol = 'FCFA'): FormattedPrice {
  return { amount: formatAmount(value), unit: type === 'rent' ? `${symbol}/mois` : symbol }
}

/** Map pins: "120k", "18,5M". Rounds before choosing the unit, so 999 999 reads "1M", not "1 000k". */
export function formatPinPrice(value: number | string): string {
  const price = Number(value)
  const thousands = Math.round(price / 100) / 10
  if (thousands >= 1000) {
    return `${decimalFormatter.format(Math.round(price / 100_000) / 10)}M`
  }
  if (price >= 1000) {
    return `${decimalFormatter.format(thousands)}k`
  }
  return amountFormatter.format(price)
}

/** Trust is stored with two decimals and shown whole. Null means "no score yet" — never zero. */
export function trustValue(score: string | null | undefined): number | null {
  if (score === null || score === undefined) {
    return null
  }
  const value = Number(score)
  return Number.isFinite(value) ? Math.round(value) : null
}

export function formatArea(size: string | null): string | null {
  const value = Number(size)
  return size !== null && Number.isFinite(value) && value > 0 ? `${formatAmount(Math.round(value))} m²` : null
}

/** French takes the singular for 0 and 1. */
export function plural(count: number, one: string, many: string): string {
  return count >= 2 ? many : one
}

export function formatCount(count: number, one: string, many: string): string {
  return `${formatAmount(count)} ${plural(count, one, many)}`
}
```

`shared/utils/labels.ts`:
```ts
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
    walk(node.children)
  })
  walk(tree)
  return {
    locations,
    propertyTypes: new Map(types.map(type => [type.id, type.name])),
    amenities: new Map(categories.flatMap(category => category.amenities.map(amenity => [amenity.id, amenity.name] as const))),
  }
}

const NUMBER_WORDS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix']
const NBSP = '\u00A0'
const quoted = (text: string): string => `«${NBSP}${text}${NBSP}»`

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
  const closing = criteria.length === 1
    ? 'Aucune annonce ne correspond à ce critère aujourd’hui.'
    : `Aucune annonce ne réunit ces ${NUMBER_WORDS[criteria.length] ?? criteria.length} critères aujourd’hui.`
  return criteria.length === 0 ? closing : `Vous cherchez : ${criteria.join(' · ')}. ${closing}`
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
      return `Sans ${quoted(names.amenities.get(relaxation.amenityId ?? '') ?? 'cet équipement')}`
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
```

`shared/utils/media.ts`:
```ts
import type { Media } from '../types/api'

export interface ImageSources {
  webp: string | null
  fallback: string | null
  src: string | null
}

/**
 * Builds srcsets from the variants map. Widths come from the "{width}.{format}"
 * keys, so the browser picks the size the layout needs rather than one the
 * server guessed. Null when there is nothing servable — a video, an
 * unprocessed or concealed image — and the caller shows the placeholder.
 */
export function imageSources(media: Media | null | undefined): ImageSources | null {
  if (!media || media.type !== 'image' || Array.isArray(media.variants)) {
    return null
  }
  const byFormat = new Map<string, Array<[number, string]>>()
  for (const [key, url] of Object.entries(media.variants)) {
    const match = /^(\d+)\.(webp|jpg)$/.exec(key)
    if (match) {
      byFormat.set(match[2], [...(byFormat.get(match[2]) ?? []), [Number(match[1]), url]])
    }
  }
  const sorted = (format: string) => (byFormat.get(format) ?? []).sort((a, b) => a[0] - b[0])
  const srcset = (format: string) => sorted(format).map(([width, url]) => `${url} ${width}w`).join(', ') || null
  const jpg = sorted('jpg')
  const webp = sorted('webp')
  const src = jpg.find(([width]) => width >= 800)?.[1] ?? jpg.at(-1)?.[1] ?? webp.at(-1)?.[1] ?? null
  if (src === null) {
    return null
  }
  return { webp: srcset('webp'), fallback: srcset('jpg'), src }
}

export function imagesOf(media: Media[]): Media[] {
  return media.filter(item => item.type === 'image')
}
```

`app/utils/tile-ladder.ts`:
```ts
/**
 * Phase A decision D5: a tile's shape follows its photo count. Few photos get
 * the standard 4:3 frame; a well-photographed listing earns a tall frame, and
 * a thorough one a strip of extra photos.
 */
export type TileVariant = 'standard' | 'tall' | 'strip'

export function tileVariant(photoCount: number): TileVariant {
  if (photoCount >= 10) {
    return 'strip'
  }
  if (photoCount >= 6) {
    return 'tall'
  }
  return 'standard'
}
```

- [ ] **Step 4: Run `npm run test:unit` — PASS.** Prove: change `type === 'rent'` to `true` in `formatPrice` and watch the sale assertion fail; change `>= 10` to `> 10` in `tileVariant` and watch the ladder test fail. Restore.

- [ ] **Step 5: Commit**

```bash
git add shared app/utils test/unit
git commit -m "feat(format): prices, pins, trust, French labels, srcsets and the tile ladder

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Capture the fixtures

**Prerequisite:** Task 1's Step 20 — the local backend at `http://drim-home.test` freshly reset (`migrate:fresh --seed && demo:seed`), on the Task 1 branch or `main` after it merges.

**Files:**
- Create: `scripts/capture-fixtures.mjs`, `fixtures/**` (generated), `test/unit/fixtures.test.ts`

**Interfaces:**
- Consumes: `fixtureKeys`, `countQuery`, `relaxationsOf`, `nearestSiblings`, `neighbourhoods`, `topNeighbourhoods`, `FEED_PER_PAGE`, `HOME_PER_PAGE` (Task 4).
- Produces: `fixtures/manifest.json` (key → path), `fixtures/locations-tree.json`, `property-types.json`, `amenities.json`, `fixtures/listings/{index,count,map,show}/…`. Scenario slugs later tasks rely on: `home-latest`, `rent` (pages 1–2), `sale` (pages 1–2), `sale-prix-croissant`, `rent-makepe-appartement-1ch`, `rent-bonapriso-vide` (empty), and `rent-{akwa,bonanjo,bonapriso,deido,kotto,makepe}`.

- [ ] **Step 1: Write the failing integrity test** — `test/unit/fixtures.test.ts`:

```ts
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ListingPage, LocationNode } from '../../shared/types/api'
import {
  countQuery, FEED_PER_PAGE, fixtureKeys, HOME_PER_PAGE, nearestSiblings, parseSearchQuery, relaxationsOf, topNeighbourhoods,
} from '../../shared/utils/search-query'

/**
 * The fixtures are the Phase B source of truth. These checks make sure every
 * request a page can make for a captured scenario resolves — a missing file
 * would otherwise surface as a "not captured" notice in front of the reviewer.
 */
const ROOT = fileURLToPath(new URL('../../fixtures/', import.meta.url))
const read = <T>(path: string): T => JSON.parse(readFileSync(join(ROOT, path), 'utf8')) as T
const manifest = read<Record<string, string>>('manifest.json')
const tree = read<{ data: LocationNode[] }>('locations-tree.json').data
const keyOf = (path: string): string => Object.entries(manifest).find(([, file]) => file === path)![0]

function queryOf(key: string) {
  const params = new URLSearchParams(key.slice(key.indexOf('?') + 1))
  const raw: Record<string, string | string[]> = {}
  for (const name of new Set(params.keys())) {
    const values = params.getAll(name)
    raw[name.replace('[]', '')] = name.endsWith('[]') ? values : values[0]
  }
  return parseSearchQuery(raw)
}

describe('captured fixtures', () => {
  it('maps every key to an existing file and leaves no file unreferenced', () => {
    const files = (readdirSync(ROOT, { recursive: true }) as string[])
      .map(file => file.replaceAll('\\', '/'))
      .filter(file => file.endsWith('.json') && file !== 'manifest.json')
    expect(Object.values(manifest).filter(file => !existsSync(join(ROOT, file)))).toEqual([])
    expect(files.filter(file => !Object.values(manifest).includes(file))).toEqual([])
  })

  it('captures the home feed and both markets', () => {
    expect(manifest[fixtureKeys.listings({ type: 'rent', per_page: HOME_PER_PAGE })]).toBe('listings/index/home-latest.p1.json')
    expect(read<ListingPage>('listings/index/rent.p1.json').meta.total).toBe(4285)
    expect(read<ListingPage>('listings/index/sale.p1.json').meta.total).toBe(715)
  })

  it('captures every neighbourhood chip the home page links to', () => {
    for (const hood of topNeighbourhoods(tree, 6)) {
      expect(manifest[fixtureKeys.listings({ type: 'rent', location_id: hood.id, per_page: FEED_PER_PAGE })], hood.name).toBeDefined()
    }
  })

  it('captures every request the empty state makes', () => {
    const empty = queryOf(keyOf('listings/index/rent-bonapriso-vide.p1.json'))
    expect(read<ListingPage>('listings/index/rent-bonapriso-vide.p1.json').meta.total).toBe(0)
    const alternatives = [
      ...relaxationsOf(empty).map(relaxation => relaxation.query),
      ...nearestSiblings(tree, empty.location_id!, 3).map(hood => countQuery({ ...empty, location_id: hood.id })),
    ]
    for (const alternative of alternatives) {
      const count = manifest[fixtureKeys.listings(alternative)]
      expect(count, fixtureKeys.listings(alternative)).toBeDefined()
      // An alternative the page links to must open a captured results page.
      if (read<ListingPage>(count).meta.total > 0) {
        expect(manifest[fixtureKeys.listings({ ...alternative, per_page: FEED_PER_PAGE })], `page behind ${count}`).toBeDefined()
      }
    }
  })

  it('captures a detail page for every listing a captured feed page shows', () => {
    const feedPages = Object.values(manifest).filter(file => file.startsWith('listings/index/'))
    for (const file of feedPages) {
      for (const listing of read<ListingPage>(file).data) {
        expect(manifest[fixtureKeys.listing(listing.id)], `${file} → ${listing.id}`).toBeDefined()
      }
    }
  })

  it('carries the agent’s trust key on every feed listing', () => {
    for (const listing of read<ListingPage>('listings/index/rent.p1.json').data) {
      expect(listing.user).toHaveProperty('trust')
    }
  })

  it('records media only under the pinned origin', () => {
    const urls = readFileSync(join(ROOT, 'listings/index/rent.p1.json'), 'utf8').match(/https?:\/\/[^"]+\/storage\/m\/[^"]+/g) ?? []
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.every(url => url.startsWith('https://drim-home.test/storage/m/'))).toBe(true)
  })
})
```

- [ ] **Step 2: Run it — FAIL** (`fixtures/manifest.json` missing).

- [ ] **Step 3: Create `scripts/capture-fixtures.mjs`**

```js
/**
 * Captures the public API into fixtures/ — the Phase B source of truth.
 *
 *   node scripts/capture-fixtures.mjs           write fixtures/
 *   node scripts/capture-fixtures.mjs --check   capture to a temp dir; fail on any difference
 *
 * Prerequisite: the local backend freshly reset —
 *   php artisan migrate:fresh --seed && php artisan demo:seed
 *
 * Keys come from shared/utils/search-query.ts, the module the server routes
 * use to look fixtures up, so a capture and a lookup cannot disagree. JSON is
 * written with recursively sorted keys so a regenerated fixture diffs only
 * where the payload really changed.
 */
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  countQuery, FEED_PER_PAGE, fixtureKeys, HOME_PER_PAGE, nearestSiblings, neighbourhoods, relaxationsOf, topNeighbourhoods,
} from '../shared/utils/search-query.ts'

// http, not https: Node rejects Laragon's self-signed certificate. Media URLs
// still carry APP_URL (https://drim-home.test), which is what MEDIA_ORIGIN pins.
const API = (process.env.FIXTURE_API_BASE ?? 'http://drim-home.test/api/v1').replace(/\/$/, '')
const MEDIA_ORIGIN = 'https://drim-home.test/storage/m/'
const EXPECTED_TOTAL = 5000
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures')
const CHECK = process.argv.includes('--check')

async function get(path) {
  const response = await fetch(`${API}/${path}`, { headers: { Accept: 'application/json' } })
  if (!response.ok) {
    throw new Error(`GET ${path} → ${response.status}: ${(await response.text()).slice(0, 300)}`)
  }
  return response.json()
}

function sortKeys(value) {
  if (Array.isArray(value)) {
    return value.map(sortKeys)
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, sortKeys(value[key])]))
  }
  return value
}

const slug = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

async function filesUnder(dir, base = dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const nested = await Promise.all(entries.map(entry => entry.isDirectory()
    ? filesUnder(join(dir, entry.name), base)
    : [join(dir, entry.name).slice(base.length + 1).replaceAll('\\', '/')]))
  return nested.flat().sort()
}

async function capture(out) {
  const manifest = {}
  const save = async (key, file, body) => {
    manifest[key] = file
    await mkdir(dirname(join(out, file)), { recursive: true })
    await writeFile(join(out, file), `${JSON.stringify(sortKeys(body), null, 2)}\n`)
  }
  const saveGet = async (key, file) => {
    const body = await get(key)
    await save(key, file, body)
    return body
  }

  const tree = await saveGet(fixtureKeys.tree, 'locations-tree.json')
  const types = await saveGet(fixtureKeys.propertyTypes, 'property-types.json')
  await saveGet(fixtureKeys.amenities, 'amenities.json')

  // Refuse a database that is not the reset demo catalogue: fixtures from any
  // other state would diff on every line.
  const rent = await get(fixtureKeys.listings({ type: 'rent', per_page: 1 }))
  const sale = await get(fixtureKeys.listings({ type: 'sale', per_page: 1 }))
  if (rent.meta.total + sale.meta.total !== EXPECTED_TOTAL) {
    throw new Error(`Expected ${EXPECTED_TOTAL} listings, found ${rent.meta.total + sale.meta.total}. Reset the backend: php artisan migrate:fresh --seed && php artisan demo:seed`)
  }
  const mediaUrl = JSON.stringify(rent).match(/https?:\/\/[^"]+\/storage\/m\//)?.[0]
  if (mediaUrl !== MEDIA_ORIGIN) {
    throw new Error(`Media URLs start with ${mediaUrl}, expected ${MEDIA_ORIGIN}. Set APP_URL=https://drim-home.test in the backend .env.`)
  }

  const locationId = (name) => {
    const hood = neighbourhoods(tree.data).find(node => node.name === name)
    if (!hood) {
      throw new Error(`No neighbourhood named ${name}`)
    }
    return hood.id
  }
  const typeId = (name) => {
    const type = types.data.find(item => item.name === name)
    if (!type) {
      throw new Error(`No property type named ${name}`)
    }
    return type.id
  }

  const scenarios = [
    { slug: 'home-latest', query: { type: 'rent', per_page: HOME_PER_PAGE }, pages: 1, home: true },
    { slug: 'rent', query: { type: 'rent' }, pages: 2 },
    { slug: 'sale', query: { type: 'sale' }, pages: 2 },
    { slug: 'sale-prix-croissant', query: { type: 'sale', sort_by: 'price', sort_direction: 'asc' }, pages: 1 },
    {
      slug: 'rent-makepe-appartement-1ch',
      query: { type: 'rent', location_id: locationId('Makepe'), property_type_id: typeId('Apartment'), min_bedrooms: 1, max_bedrooms: 1 },
      pages: 1,
    },
    {
      // Measured empty on the reset catalogue: raising the budget to 90 000
      // finds 9; Bonanjo has 6 and Akwa 7 under the same filters.
      slug: 'rent-bonapriso-vide',
      query: { type: 'rent', location_id: locationId('Bonapriso'), min_bedrooms: 2, max_bedrooms: 2, is_furnished: true, max_price: 60000 },
      pages: 1,
      empty: true,
    },
    ...topNeighbourhoods(tree.data, 6).map(hood => ({ slug: `rent-${slug(hood.name)}`, query: { type: 'rent', location_id: hood.id }, pages: 1 })),
  ]

  const listingIds = new Set()
  const maps = new Set()

  for (const scenario of scenarios) {
    for (let page = 1; page <= scenario.pages; page++) {
      const query = { ...scenario.query, per_page: scenario.query.per_page ?? FEED_PER_PAGE, page }
      const key = fixtureKeys.listings(query)
      if (manifest[key] !== undefined) {
        continue
      }
      const body = await saveGet(key, `listings/index/${scenario.slug}.p${page}.json`)
      if (scenario.empty === true && body.meta.total !== 0) {
        throw new Error(`${scenario.slug} should be empty but matched ${body.meta.total}`)
      }
      if (scenario.empty !== true && body.meta.total === 0) {
        throw new Error(`${scenario.slug} is unexpectedly empty`)
      }
      body.data.forEach(listing => listingIds.add(listing.id))
    }
    if (scenario.home === true) {
      continue
    }

    // The filter sheet's live count for this search.
    await saveGet(fixtureKeys.listings(countQuery(scenario.query)), `listings/count/${scenario.slug}.json`)

    if (scenario.empty === true) {
      // Each alternative the empty state offers: its count, and — when it has
      // results — the page its link opens, so clicking it works in Phase B.
      const alternatives = [
        ...relaxationsOf(scenario.query).map(relaxation => ({
          suffix: relaxation.kind === 'amenity' ? `amenity-${relaxation.amenityId}` : relaxation.kind,
          query: relaxation.query,
        })),
        ...nearestSiblings(tree.data, scenario.query.location_id, 3).map(hood => ({
          suffix: `voisin-${slug(hood.name)}`,
          query: countQuery({ ...scenario.query, location_id: hood.id }),
        })),
      ]
      for (const alternative of alternatives) {
        const counted = await saveGet(fixtureKeys.listings(alternative.query), `listings/count/${scenario.slug}--${alternative.suffix}.json`)
        if (counted.meta.total > 0) {
          const page = await saveGet(fixtureKeys.listings({ ...alternative.query, per_page: FEED_PER_PAGE }), `listings/index/${scenario.slug}--${alternative.suffix}.p1.json`)
          page.data.forEach(listing => listingIds.add(listing.id))
        }
      }
    }

    const mapKey = fixtureKeys.map(scenario.query)
    if (!maps.has(mapKey)) {
      maps.add(mapKey)
      await saveGet(mapKey, `listings/map/${scenario.slug}.json`)
    }
  }

  for (const id of [...listingIds].sort()) {
    await saveGet(fixtureKeys.listing(id), `listings/show/${id}.json`)
  }

  await writeFile(join(out, 'manifest.json'), `${JSON.stringify(sortKeys(manifest), null, 2)}\n`)
  return Object.keys(manifest).length
}

async function main() {
  if (!CHECK) {
    await rm(ROOT, { recursive: true, force: true })
    const count = await capture(ROOT)
    console.log(`Captured ${count} fixtures into fixtures/.`)
    return
  }
  const temp = await mkdtemp(join(tmpdir(), 'drymhome-fixtures-'))
  try {
    await capture(temp)
    const [fresh, committed] = await Promise.all([filesUnder(temp), filesUnder(ROOT)])
    const differences = [
      ...fresh.filter(file => !committed.includes(file)).map(file => `added    ${file}`),
      ...committed.filter(file => !fresh.includes(file)).map(file => `removed  ${file}`),
    ]
    for (const file of fresh.filter(file => committed.includes(file))) {
      const [a, b] = await Promise.all([readFile(join(temp, file), 'utf8'), readFile(join(ROOT, file), 'utf8')])
      if (a !== b) {
        differences.push(`changed  ${file}`)
      }
    }
    if (differences.length > 0) {
      console.error(`Fixtures differ from a fresh capture (${differences.length}):\n${differences.slice(0, 40).join('\n')}`)
      process.exitCode = 1
      return
    }
    console.log(`Fixtures match a fresh capture (${fresh.length} files).`)
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

await main()
```

- [ ] **Step 4: Capture and run the integrity test**

```bash
npm run fixtures:capture
npm run test:unit
```
Expected: `Captured N fixtures` (roughly 330–360), and every unit test passes. Prove the integrity test: delete one `listings/show/…json` file and watch the detail-coverage test fail; restore with `git checkout -- fixtures` after the commit, or recapture.

- [ ] **Step 5: Prove regeneration is deterministic** (the spec's requirement)

```bash
npm run fixtures:check
cd /d/laragon/www/drim-home && php artisan migrate:fresh --seed && php artisan demo:seed && cd /d/laragon/www/drim-home-fo
npm run fixtures:check
```
Expected both times: `Fixtures match a fresh capture`. The second run is the real proof — it re-seeds from scratch. If it reports changes, the backend is not deterministic yet: find the field that moved (`git diff --no-index` between the temp capture and `fixtures/`) and stop; do not commit.

- [ ] **Step 6: Commit**

```bash
git add scripts fixtures test/unit/fixtures.test.ts
git commit -m "feat(fixtures): capture the public API deterministically, with a check mode

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Server routes on fixtures, and placeholder media

**Files:**
- Create: `server/utils/fixtures.ts`, `server/api/listings/index.get.ts`, `server/api/listings/[id].get.ts`, `server/api/listings/map.get.ts`, `server/api/locations/tree.get.ts`, `server/api/property-types.get.ts`, `server/api/amenities.get.ts`, `server/routes/fixture-media/m/[id]/[file].get.ts`
- Modify: `nuxt.config.ts`
- Test: `test/e2e/api.test.ts`

**Interfaces:**
- Consumes: `parseSearchQuery`, `fixtureKeys`, `isUuid` (auto-imported from `shared/utils` in the server).
- Produces: the six routes return the captured body with media variant URLs rewritten to `/fixture-media/m/{id}/{file}`. An uncaptured key answers **404** with body `{ statusCode: 404, statusMessage: 'Fixture not captured', data: { reason: 'fixture-not-captured', key } }`. An invalid listing id answers 404.

- [ ] **Step 1: Write the failing route tests** — `test/e2e/api.test.ts`:

```ts
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { $fetch, fetch, setup } from '@nuxt/test-utils/e2e'
import type { AmenityCategory, ListingPage, ListingResponse, LocationNode, MapResponse, PropertyType } from '../../shared/types/api'

const fixture = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../../fixtures/${path}`, import.meta.url), 'utf8')) as T
const firstRent = fixture<ListingPage>('listings/index/rent.p1.json').data[0]

describe('server routes', async () => {
  await setup({ rootDir: fileURLToPath(new URL('../..', import.meta.url)), server: true })

  it('serves the rent feed and honours its parameters', async () => {
    const page = await $fetch<ListingPage>('/api/listings', { query: { type: 'rent', per_page: '24' } })
    expect(page.meta.total).toBe(4285)
    expect(page.data).toHaveLength(24)
    expect(page.data.every(listing => listing.type === 'rent')).toBe(true)
  })

  it('serves the sale feed', async () => {
    const page = await $fetch<ListingPage>('/api/listings', { query: { type: 'sale', per_page: '24' } })
    expect(page.meta.total).toBe(715)
    expect(page.data.every(listing => listing.type === 'sale')).toBe(true)
  })

  it('treats a malformed query as the default search rather than failing', async () => {
    const page = await $fetch<ListingPage>('/api/listings', { query: { type: 'foo', min_bedrooms: '-1', page: 'abc', amenity_ids: 'nope', per_page: '24' } })
    expect(page.meta.total).toBe(4285)
  })

  it('answers an uncaptured search with a 404 the page can recognise', async () => {
    const response = await fetch('/api/listings?type=rent&min_bedrooms=7&per_page=24')
    expect(response.status).toBe(404)
    expect((await response.json()).data).toMatchObject({ reason: 'fixture-not-captured' })
  })

  it('serves a captured listing with its media pointed at the placeholder route', async () => {
    const { data } = await $fetch<ListingResponse>(`/api/listings/${firstRent.id}`)
    expect(data.id).toBe(firstRent.id)
    const urls = data.property.media.flatMap(media => Array.isArray(media.variants) ? [] : Object.values(media.variants))
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.every(url => url.startsWith('/fixture-media/m/'))).toBe(true)
  })

  it('answers an unknown or malformed listing id with a 404', async () => {
    expect((await fetch('/api/listings/00000000-0000-4000-8000-000000000000')).status).toBe(404)
    expect((await fetch('/api/listings/not-a-uuid')).status).toBe(404)
  })

  it('serves map pins and the reference data', async () => {
    const map = await $fetch<MapResponse>('/api/listings/map', { query: { type: 'rent' } })
    expect(map.data.length).toBeGreaterThan(0)
    expect(map.data.length).toBeLessThanOrEqual(500)
    expect((await $fetch<{ data: LocationNode[] }>('/api/locations/tree')).data[0].name).toBe('Cameroon')
    expect((await $fetch<{ data: PropertyType[] }>('/api/property-types')).data).toHaveLength(7)
    expect((await $fetch<{ data: AmenityCategory[] }>('/api/amenities')).data.length).toBeGreaterThan(0)
  })

  it('serves placeholder bytes for seeded photos', async () => {
    const response = await fetch(`/fixture-media/m/${firstRent.property.media[0].id}/400.webp`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('image/svg+xml')
  })
})
```

- [ ] **Step 2: Run `npm run test:api` — FAIL** (routes return the Nuxt 404 page).

- [ ] **Step 3: Bundle the fixtures as server assets** — in `nuxt.config.ts` add at the top `import { fileURLToPath } from 'node:url'` and inside the config:

```ts
  // Phase B: fixtures ship inside the server bundle, so a production build
  // serves them with no file-system path to configure. Removed at integration.
  nitro: {
    serverAssets: [{ baseName: 'fixtures', dir: fileURLToPath(new URL('./fixtures', import.meta.url)) }],
  },
```

- [ ] **Step 4: `server/utils/fixtures.ts`**

```ts
/**
 * Phase B data source. Every server route asks for a fixture by the canonical
 * key the capture script recorded it under (shared/utils/search-query.ts). At
 * integration the routes proxy Laravel instead and this file is deleted.
 */
const MEDIA_ORIGIN = /^https?:\/\/[^/]+\/storage\/m\//

let manifest: Promise<Record<string, string> | null> | undefined

export async function readFixture<T>(key: string): Promise<T> {
  const storage = useStorage('assets:fixtures')
  manifest ??= storage.getItem<Record<string, string>>('manifest.json')
  const file = (await manifest)?.[key]
  if (file === undefined) {
    throw createError({ statusCode: 404, statusMessage: 'Fixture not captured', data: { reason: 'fixture-not-captured', key } })
  }
  const body = await storage.getItem<T>(file)
  if (body === null) {
    throw createError({ statusCode: 500, statusMessage: `Fixture file missing: ${file}` })
  }
  return localiseMedia(body)
}

/** Seeded media have no bytes; point their URLs at the placeholder route. */
export function localiseMedia<T>(value: T): T {
  if (typeof value === 'string') {
    return value.replace(MEDIA_ORIGIN, '/fixture-media/m/') as T
  }
  if (Array.isArray(value)) {
    return value.map(item => localiseMedia(item)) as T
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, localiseMedia(item)])) as T
  }
  return value
}
```

- [ ] **Step 5: The six routes.**

`server/api/listings/index.get.ts`:
```ts
import type { ListingPage } from '#shared/types/api'

export default defineEventHandler(event =>
  readFixture<ListingPage>(fixtureKeys.listings(parseSearchQuery(getQuery(event)))))
```

`server/api/listings/[id].get.ts`:
```ts
import type { ListingResponse } from '#shared/types/api'

export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id')
  if (!isUuid(id)) {
    throw createError({ statusCode: 404, statusMessage: 'Listing not found' })
  }
  return readFixture<ListingResponse>(fixtureKeys.listing(id))
})
```

`server/api/listings/map.get.ts`:
```ts
import type { MapResponse } from '#shared/types/api'

export default defineEventHandler(event =>
  readFixture<MapResponse>(fixtureKeys.map(parseSearchQuery(getQuery(event)))))
```

`server/api/locations/tree.get.ts`:
```ts
import type { DataEnvelope, LocationNode } from '#shared/types/api'

export default defineEventHandler(() => readFixture<DataEnvelope<LocationNode[]>>(fixtureKeys.tree))
```

`server/api/property-types.get.ts`:
```ts
import type { DataEnvelope, PropertyType } from '#shared/types/api'

export default defineEventHandler(() => readFixture<DataEnvelope<PropertyType[]>>(fixtureKeys.propertyTypes))
```

`server/api/amenities.get.ts`:
```ts
import type { AmenityCategory, DataEnvelope } from '#shared/types/api'

export default defineEventHandler(() => readFixture<DataEnvelope<AmenityCategory[]>>(fixtureKeys.amenities))
```

- [ ] **Step 6: Placeholder media** — `server/routes/fixture-media/m/[id]/[file].get.ts`:

```ts
/**
 * Phase B stand-in for media bytes, which the seeded backend never had. Every
 * variant URL in the fixtures is rewritten to this route (server/utils/fixtures.ts)
 * and answered with a paper-toned SVG in the mockup's `.photo` treatment —
 * varied per photo so a feed of placeholders still reads as separate images.
 */
const PAPER_TONES: ReadonlyArray<readonly [string, string]> = [
  ['#EFE9E0', '#E2D9CC'],
  ['#EDE6DC', '#DDD3C5'],
  ['#F1EBE3', '#E6DED2'],
  ['#EAE3D8', '#D9CFC1'],
]

export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id')
  if (!isUuid(id)) {
    throw createError({ statusCode: 404 })
  }
  const [from, to] = PAPER_TONES[Number.parseInt(id.slice(0, 2), 16) % PAPER_TONES.length]
  setResponseHeaders(event, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=86400' })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`
    + `<rect width="400" height="300" fill="url(#g)"/>`
    + `<path d="M170 172 L200 142 L230 172 V202 H170 Z" fill="none" stroke="#C9BFB2" stroke-width="4" stroke-linejoin="round"/>`
    + `</svg>`
})
```

- [ ] **Step 7: Run `npm run test:api` — PASS.** If `storage.getItem` returns the JSON as a string rather than an object on this Nitro version, parse it there (`typeof body === 'string' ? JSON.parse(body) : body`) and note it in the report. Prove the 404 contract: change `'fixture-not-captured'` in `fixtures.ts`, watch the uncaptured test fail; restore.

- [ ] **Step 8: Commit**

```bash
git add server nuxt.config.ts test/e2e/api.test.ts
git commit -m "feat(server): API routes served from fixtures, with placeholder media bytes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: The listing tile family

**Files:**
- Create: `app/components/PhotoFrame.vue`, `TrustScore.vue`, `TrustBadge.vue`, `ListingTile.vue`, `app/composables/useHoveredListing.ts`
- Test: `test/nuxt/factories.ts`, `test/nuxt/listing-tile.test.ts`

**Interfaces:**
- Consumes: `formatPrice`, `trustValue`, `listingSummary`, `photoCountLabel`, `imageSources`, `imagesOf`, `tileVariant`.
- Produces: `<PhotoFrame :media sizes ratio? eager? decorative?>` (default slot = overlays), `<TrustScore :score>`, `<TrustBadge :label>`, `<ListingTile :listing eager?>`; `useHoveredListing(): Ref<string | null>`.

- [ ] **Step 1: Test factories** — `test/nuxt/factories.ts`:

```ts
import type { Listing, Media } from '#shared/types/api'

export function makeMedia(overrides: Partial<Media> = {}): Media {
  const id = overrides.id ?? '11111111-1111-4111-8111-111111111111'
  return {
    id, type: 'image', url: null, mime_type: 'image/jpeg', size: 1000, alt_text: 'Séjour', is_primary: true, order: 0,
    variants: { '400.webp': `/fixture-media/m/${id}/400.webp`, '400.jpg': `/fixture-media/m/${id}/400.jpg`, '800.webp': `/fixture-media/m/${id}/800.webp`, '800.jpg': `/fixture-media/m/${id}/800.jpg` },
    width: 1600, height: 1200, ...overrides,
  }
}

export function makeListing(overrides: { type?: Listing['type'], price?: string, mediaCount?: number, trust?: Listing['user']['trust'] | 'absent' } = {}): Listing {
  const mediaCount = overrides.mediaCount ?? 4
  const media = Array.from({ length: Math.min(3, mediaCount) }, (_, i) => makeMedia({ id: `2222222${i}-2222-4222-8222-222222222222`, order: i, is_primary: i === 0 }))
  const user: Listing['user'] = { id: 'u', first_name: 'Karlee', last_name: 'Hahn', created_at: '2026-10-05T12:00:00Z' }
  if (overrides.trust !== 'absent') {
    user.trust = overrides.trust === undefined ? { score: '61.37' } : overrides.trust
  }
  return {
    id: 'fb81b561-9bf6-5fb0-bb0a-4b907608cc68', type: overrides.type ?? 'rent', type_label: 'Rent', price: overrides.price ?? '120000.00',
    currency: { iso_code: 'XAF', symbol: 'FCFA', decimal_places: 0 }, country: { iso_code: 'CM', name: 'Cameroon' },
    visit_fee: '3000.00', status: 'active', status_label: 'Active', available_from: null,
    property: {
      id: 'p', title: 'Appartement à Makepe', description: null, bedrooms: 2, bathrooms: 1, toilets: 1, size: '60.00', is_furnished: false,
      property_type: { id: 't', name: 'Apartment', description: null },
      location: { id: 'l', type: 'neighborhood', type_label: 'Neighborhood', name: 'Makepe', lat: '4.06', long: '9.73' },
      media, media_count: mediaCount, created_at: '2026-10-05T12:00:00Z', updated_at: '2026-10-05T12:00:00Z',
    },
    user, created_at: '2026-10-05T12:00:00Z', updated_at: '2026-10-05T12:00:00Z',
  }
}
```

- [ ] **Step 2: Write the failing tests** — `test/nuxt/listing-tile.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ListingTile from '~/components/ListingTile.vue'
import PhotoFrame from '~/components/PhotoFrame.vue'
import { useHoveredListing } from '~/composables/useHoveredListing'
import { makeListing, makeMedia } from './factories'

describe('PhotoFrame', () => {
  it('offers webp with a jpeg fallback, sized by width', async () => {
    const frame = await mountSuspended(PhotoFrame, { props: { media: makeMedia(), sizes: '50vw' } })
    expect(frame.find('source').attributes('type')).toBe('image/webp')
    expect(frame.find('source').attributes('srcset')).toMatch(/400\.webp 400w, .*800\.webp 800w/)
    expect(frame.find('img').attributes('alt')).toBe('Séjour')
    expect(frame.find('img').attributes('width')).toBe('1600')
  })

  it('shows the paper placeholder, never a broken image, when there is nothing to serve', async () => {
    for (const media of [makeMedia({ variants: [] }), makeMedia({ type: 'video', variants: [] }), null]) {
      const frame = await mountSuspended(PhotoFrame, { props: { media, sizes: '50vw' } })
      expect(frame.find('img').exists()).toBe(false)
      expect(frame.classes()).toContain('photo')
    }
  })

  it('reserves the photo’s own ratio before it loads', async () => {
    const frame = await mountSuspended(PhotoFrame, { props: { media: makeMedia({ width: 1200, height: 1600 }), sizes: '50vw' } })
    expect(frame.attributes('style')).toContain('aspect-ratio: 1200 / 1600')
  })
})

describe('ListingTile', () => {
  it('prices rent per month and sale outright', async () => {
    const rent = await mountSuspended(ListingTile, { props: { listing: makeListing() } })
    expect(rent.find('.tile__price').text()).toMatch(/^120\s000 FCFA\/mois$/)
    const sale = await mountSuspended(ListingTile, { props: { listing: makeListing({ type: 'sale', price: '45000000.00' }) } })
    expect(sale.find('.tile__price').text()).toMatch(/^45\s000\s000 FCFA$/)
    expect(sale.text()).not.toContain('mois')
  })

  it('shows trust rounded, and nothing at all for an agent without a score', async () => {
    expect((await mountSuspended(ListingTile, { props: { listing: makeListing() } })).find('.score').text()).toBe('Confiance 61')
    for (const trust of [null, 'absent'] as const) {
      const tile = await mountSuspended(ListingTile, { props: { listing: makeListing({ trust }) } })
      expect(tile.find('.score').exists()).toBe(false)
      expect(tile.text()).not.toMatch(/Confiance|NaN/)
    }
  })

  it('climbs the ladder with the photo count', async () => {
    expect((await mountSuspended(ListingTile, { props: { listing: makeListing({ mediaCount: 4 }) } })).find('.tile').classes()).toContain('tile--standard')
    expect((await mountSuspended(ListingTile, { props: { listing: makeListing({ mediaCount: 7 }) } })).find('.tile').classes()).toContain('tile--tall')
    const strip = await mountSuspended(ListingTile, { props: { listing: makeListing({ mediaCount: 12 }) } })
    expect(strip.find('.tile').classes()).toContain('tile--strip')
    expect(strip.find('.strip__more').text()).toBe('+9')
    expect(strip.find('.photo__count').text()).toBe('12 photos')
  })

  it('links to the listing, and keeps the save control outside that link', async () => {
    const tile = await mountSuspended(ListingTile, { props: { listing: makeListing() } })
    expect(tile.find('a.tile').attributes('href')).toBe('/annonce/fb81b561-9bf6-5fb0-bb0a-4b907608cc68')
    expect(tile.find('a.tile a').exists()).toBe(false)
    expect(tile.find('a.tile__save').attributes('aria-label')).toBe('Enregistrer cette annonce')
  })

  it('tells the map which listing is hovered', async () => {
    const tile = await mountSuspended(ListingTile, { props: { listing: makeListing() } })
    await tile.trigger('mouseenter')
    expect(useHoveredListing().value).toBe('fb81b561-9bf6-5fb0-bb0a-4b907608cc68')
    await tile.trigger('mouseleave')
    expect(useHoveredListing().value).toBeNull()
  })
})
```

- [ ] **Step 3: Run `npm run test:nuxt` — FAIL** (components missing).

- [ ] **Step 4: Implement.**

`app/composables/useHoveredListing.ts`:
```ts
/** The listing under the pointer or focus, shared between the feed and its map pins. */
export function useHoveredListing() {
  return useState<string | null>('hovered-listing', () => null)
}
```

`app/components/PhotoFrame.vue`:
```vue
<script setup lang="ts">
import type { Media } from '#shared/types/api'

/**
 * Photos reserve their ratio so nothing reflows as they arrive — the worst
 * failure of a photo feed on a slow connection (Phase A). With nothing
 * servable it stays the paper placeholder; it never renders a broken image.
 */
const props = withDefaults(defineProps<{
  media?: Media | null
  sizes: string
  ratio?: string
  eager?: boolean
  decorative?: boolean
}>(), { media: null, ratio: undefined, eager: false, decorative: false })

const sources = computed(() => imageSources(props.media))
const aspect = computed(() => props.ratio
  ?? (props.media?.width && props.media.height ? `${props.media.width} / ${props.media.height}` : '4 / 3'))
const alt = computed(() => props.decorative ? '' : (props.media?.alt_text ?? 'Photo de l’annonce'))
</script>

<template>
  <span class="photo" :style="{ aspectRatio: aspect }">
    <picture v-if="sources">
      <source v-if="sources.webp" type="image/webp" :srcset="sources.webp" :sizes="sizes">
      <img
        :src="sources.src ?? undefined"
        :srcset="sources.fallback ?? undefined"
        :sizes="sizes"
        :width="media?.width ?? undefined"
        :height="media?.height ?? undefined"
        :alt="alt"
        :loading="eager ? 'eager' : 'lazy'"
        :fetchpriority="eager ? 'high' : 'auto'"
        decoding="async"
      >
    </picture>
    <slot />
  </span>
</template>

<style scoped>
.photo{position:relative;display:block;overflow:hidden;background:linear-gradient(135deg,#EFE9E0 0 45%,#EAE4DB 45% 55%,#EFE9E0 55% 100%)}
.photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
</style>
```

`app/components/TrustScore.vue`:
```vue
<script setup lang="ts">
/**
 * The agent's trust score — the only teal on a tile. An agent without a score
 * shows nothing: "Confiance 0" would state something false.
 */
const props = defineProps<{ score?: string | null }>()
const value = computed(() => trustValue(props.score))
</script>

<template>
  <span v-if="value !== null" class="score" :aria-label="`Score de confiance : ${value} sur 100`">Confiance {{ value }}</span>
</template>

<style scoped>
.score{display:inline-flex;align-items:baseline;gap:var(--space-1);color:var(--color-trust);font-weight:600;font-variant-numeric:tabular-nums}
</style>
```

`app/components/TrustBadge.vue`:
```vue
<script setup lang="ts">
/** A verification fact ("Identité vérifiée", "Enregistré"), in the reserved trust colour. */
defineProps<{ label: string }>()
</script>

<template>
  <span class="badge-trust"><span aria-hidden="true">✓</span> {{ label }}</span>
</template>

<style scoped>
.badge-trust{display:inline-flex;align-items:center;gap:var(--space-1);padding:2px var(--space-2);border-radius:var(--radius-chip);background:color-mix(in srgb,var(--color-trust) 12%,var(--color-surface));color:var(--color-trust);font-size:var(--text-xs);font-weight:600}
</style>
```

`app/components/ListingTile.vue`:
```vue
<script setup lang="ts">
import type { Listing } from '#shared/types/api'

/**
 * The feed tile. Its shape follows the photo count (decision D5). The save
 * control sits beside the link, not inside it: an interactive element inside
 * a link is invalid and unreachable by keyboard.
 */
const props = withDefaults(defineProps<{ listing: Listing, eager?: boolean }>(), { eager: false })

const hovered = useHoveredListing()
const images = computed(() => imagesOf(props.listing.property.media))
const photoCount = computed(() => props.listing.property.media_count ?? images.value.length)
const variant = computed(() => tileVariant(photoCount.value))
const price = computed(() => formatPrice(props.listing.price, props.listing.type, props.listing.currency.symbol))
const summary = computed(() => listingSummary(props.listing))
const remaining = computed(() => Math.max(0, photoCount.value - images.value.length))
const sizes = '(min-width: 1280px) 300px, (min-width: 640px) 33vw, 50vw'

function enter(): void {
  hovered.value = props.listing.id
}

function leave(): void {
  if (hovered.value === props.listing.id) {
    hovered.value = null
  }
}
</script>

<template>
  <article class="tile-wrap" @mouseenter="enter" @mouseleave="leave">
    <NuxtLink :to="`/annonce/${listing.id}`" :class="['tile', `tile--${variant}`]" @focus="enter" @blur="leave">
      <PhotoFrame :media="images[0]" :ratio="variant === 'standard' ? '4 / 3' : '3 / 4'" :sizes="sizes" :eager="eager">
        <span v-if="photoCount > 1" class="photo__count">{{ photoCountLabel(photoCount) }}</span>
      </PhotoFrame>
      <span v-if="variant === 'strip'" class="strip" aria-hidden="true">
        <PhotoFrame :media="images[1]" ratio="1 / 1" sizes="120px" decorative />
        <PhotoFrame :media="images[2]" ratio="1 / 1" sizes="120px" decorative />
        <span class="strip__more">+{{ remaining }}</span>
      </span>
      <span class="tile__body">
        <b class="tile__price">{{ price.amount }} <span class="meta">{{ price.unit }}</span></b>
        <span class="meta">{{ summary }}</span>
        <TrustScore :score="listing.user.trust?.score" />
      </span>
    </NuxtLink>
    <NuxtLink class="tile__save" :to="`/connexion?redirect=/annonce/${listing.id}`" aria-label="Enregistrer cette annonce">♡</NuxtLink>
  </article>
</template>

<style scoped>
.tile-wrap{position:relative;break-inside:avoid;margin-bottom:var(--space-3)}
.tile{display:block;color:inherit;text-decoration:none;background:var(--color-surface);border:1px solid var(--color-hairline);border-radius:var(--radius-card);overflow:hidden}
.tile__body{display:grid;gap:var(--space-1);justify-items:start;padding:var(--space-3)}
.tile__price{font-size:var(--text-lg);font-weight:600;font-variant-numeric:tabular-nums}
.tile__price .meta{font-weight:400}
.photo__count{position:absolute;right:var(--space-2);bottom:var(--space-2);padding:2px var(--space-2);border-radius:var(--radius-chip);background:color-mix(in srgb,var(--color-ink) 78%,transparent);color:var(--color-surface);font-size:var(--text-xs)}
.strip{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;margin-top:2px}
.strip__more{display:grid;place-items:center;aspect-ratio:1;background:#EFE9E0;color:var(--color-ink);font-size:var(--text-sm);font-weight:600}
.tile__save{position:absolute;right:var(--space-2);top:var(--space-2);width:44px;height:44px;display:grid;place-items:center;border-radius:50%;background:var(--color-surface);border:1px solid var(--color-hairline);color:var(--color-ink);text-decoration:none}
@media (max-width:639.98px){.tile-wrap{margin-bottom:var(--space-2)}}
</style>
```

- [ ] **Step 5: Complete the trust-colour test** — add this case inside the `describe` in `test/unit/trust-colour.test.ts`:

```ts
  it('is used by both trust components', () => {
    for (const file of ['components/TrustScore.vue', 'components/TrustBadge.vue']) {
      expect(readFileSync(join(APP, file), 'utf8'), file).toMatch(TRUST)
    }
  })
```

- [ ] **Step 6: Run `npm run test:nuxt` and `npm run test:unit` — PASS.** Prove three things: in `TrustScore.vue` change `v-if="value !== null"` to `v-if="true"` and watch the no-score test fail; add `color: var(--color-trust)` to `.tile__price` in `ListingTile.vue` and watch the reservation test name the file; restore both.

- [ ] **Step 7: Commit**

```bash
git add app test/nuxt test/unit/trust-colour.test.ts
git commit -m "feat(listing): tile, photo frame and trust components with the photo ladder

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Navigation and filters — `TopNav`, `LocationField`, `FilterBar`, `FilterSheet`

**Files:**
- Create: `app/plugins/primevue.ts`, `app/utils/search-ui.ts`, `app/components/TopNav.vue`, `LocationField.vue`, `FilterBar.vue`, `FilterSheet.vue`
- Modify: `package.json`, `package-lock.json`
- Test: `test/unit/licences.test.ts`, `test/nuxt/filters.test.ts`

**Interfaces:**
- Consumes: `SearchQuery`, `activeFilterCount`, `countQuery`, `toFetchQuery`, `compactQuery`; `NameIndex`, `bedroomsLabel`, `priceChipLabel`, `sortLabel`, `SORT_CHOICES`, `resultHeading`.
- Produces: from `app/utils/search-ui.ts` — `type FilterGroup = 'property_type' | 'price' | 'bedrooms' | 'amenities' | 'sort'` and `interface Suggestion { label, count, to }` (Task 10 uses it); consumers import them explicitly with `import type { … } from '~/utils/search-ui'`. `<TopNav variant="home|search">` (default slot under the search variant's row); `<LocationField :model-value :neighbourhoods name? @update:model-value>`; `<FilterBar :query :names @open(group: FilterGroup | null) @type(type: MarketType)>`; `<FilterSheet :open :query :property-types :amenities :focus? @close @apply(query: SearchQuery)>`.
- Produces: PrimeVue installed app-wide in **unstyled** mode by `app/plugins/primevue.ts`; components import `primevue/<name>` where they use it, never globally (Task 14's photo viewer relies on this).

- [ ] **Step 1: Install PrimeVue 4, pinned.** npm's `latest` tag is **5.0.2** — the commercially licensed line, which without a key draws a badge no CSS can hide. A bare `npm install primevue` would pull it.

```bash
npm install primevue@4.5.5 --save-exact
node -e "const p=require('primevue/package.json'); console.log(p.name, p.version, p.license)"
```
Expected: `primevue 4.5.5 MIT`, and `package.json` lists `"primevue": "4.5.5"` with no caret. Do not install `@primevue/nuxt-module` or `@primeuix/themes`: unstyled mode needs neither, and the module would add `@primevue/forms`, `unplugin-vue-components` and a Nuxt 3 kit for nothing.

- [ ] **Step 2: Guard the licence in CI** — `test/unit/licences.test.ts`:

```ts
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * PrimeVue 5 and the @primeuix packages it brings moved to a commercial
 * licence, and npm's `latest` tag points there — one careless install would
 * ship it. These checks fail the build first, transitive packages included.
 */
const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const read = (path: string) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'))

interface Installed { name: string, version: string, license: string }

function primePackages(): Installed[] {
  const found: Installed[] = []
  const visit = (modules: string): void => {
    if (!existsSync(modules)) {
      return
    }
    for (const entry of readdirSync(modules)) {
      const dirs = entry === '@primevue' || entry === '@primeuix'
        ? readdirSync(join(modules, entry)).map(name => join(modules, entry, name))
        : entry === 'primevue' ? [join(modules, entry)] : []
      for (const dir of dirs) {
        const manifest = join(dir, 'package.json')
        if (existsSync(manifest)) {
          const { name, version, license } = JSON.parse(readFileSync(manifest, 'utf8')) as Installed
          found.push({ name, version, license })
        }
        visit(join(dir, 'node_modules'))
      }
    }
  }
  visit(join(ROOT, 'node_modules'))
  return found
}

describe('PrimeVue licence', () => {
  it('pins PrimeVue to the MIT 4.x line, exactly', () => {
    expect(read('package.json').dependencies.primevue).toBe('4.5.5')
    expect(read('node_modules/primevue/package.json').version).toMatch(/^4\./)
  })

  it('keeps every installed Prime package — transitive ones included — on MIT', () => {
    const packages = primePackages()
    expect(packages.length).toBeGreaterThan(1)
    expect(packages.filter(pkg => pkg.license !== 'MIT')).toEqual([])
  })
})
```

Run `npm run test:unit` — PASS. Prove it: change the pin in `package.json` to `"^4.5.5"`, watch the first test fail; restore.

- [ ] **Step 3: Write the failing tests** — `test/nuxt/filters.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import FilterBar from '~/components/FilterBar.vue'
import FilterSheet from '~/components/FilterSheet.vue'

const APT = '0ce78c3a-e2dc-4b1e-ae72-4c727ce1f570'
const PARKING = 'f9d12892-d2f3-443f-8d01-c767841e65a4'
const MAKEPE = '1ceb380f-f9f6-44cd-ab3e-e0b525a903da'
const propertyTypes = [{ id: APT, name: 'Apartment', description: null }]
const amenities = [{ id: 'cat', name: 'Luxury', amenities: [{ id: PARKING, name: 'Parking' }] }]
const names = { locations: new Map([[MAKEPE, 'Makepe']]), propertyTypes: new Map([[APT, 'Apartment']]), amenities: new Map([[PARKING, 'Parking']]) }

describe('FilterBar', () => {
  it('states each active filter on its chip and counts them on the sheet button', async () => {
    const bar = await mountSuspended(FilterBar, { props: { names, query: { type: 'rent', property_type_id: APT, min_bedrooms: 1, max_bedrooms: 1, max_price: 100000 } } })
    const chips = bar.findAll('.chip').map(chip => chip.text())
    expect(chips).toEqual(expect.arrayContaining(['Apartment', '1 chambre', 'Moins de 100\u202F000', 'Tri : Plus récentes']))
    expect(bar.find('.filters__count').text()).toBe('3')
  })

  it('offers "Meublé" only when renting', async () => {
    const sale = await mountSuspended(FilterBar, { props: { names, query: { type: 'sale' } } })
    expect(sale.findAll('.chip').map(chip => chip.text())).not.toContain('Meublé')
  })

  it('opens the sheet on the group a chip names', async () => {
    const bar = await mountSuspended(FilterBar, { props: { names, query: { type: 'rent' } } })
    await bar.findAll('.chip').find(chip => chip.text() === 'Chambres')!.trigger('click')
    expect(bar.emitted('open')?.at(-1)).toEqual(['bedrooms'])
  })
})

describe('FilterSheet', () => {
  const base = { open: true, propertyTypes, amenities, query: { type: 'rent' as const, location_id: MAKEPE } }

  // PrimeVue's Dialog teleports to <body>, outside the mounted wrapper: query the document.
  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')
  const button = (label: string) => [...(dialog()?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    .find(element => element.textContent?.trim() === label)
  const press = async (label: string) => {
    button(label)!.click()
    await flushPromises()
  }
  const submit = async () => {
    dialog()!.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await flushPromises()
  }
  const open = async (props: Record<string, unknown> = base) => {
    const sheet = await mountSuspended(FilterSheet, { props, attachTo: document.body })
    await flushPromises()
    return sheet
  }

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('opens as a modal dialog named by its heading', async () => {
    await open()
    expect(dialog()?.getAttribute('aria-modal')).toBe('true')
    expect(dialog()?.getAttribute('aria-labelledby')).toBe('filtersheet-title')
    expect(document.getElementById('filtersheet-title')?.textContent).toBe('Filtres')
  })

  it('applies the chosen type and bedrooms, keeping the location', async () => {
    const sheet = await open()
    await press('Apartment')
    await press('1')
    await submit()
    expect(sheet.emitted('apply')?.at(-1)).toEqual([{ type: 'rent', location_id: MAKEPE, property_type_id: APT, min_bedrooms: 1, max_bedrooms: 1 }])
  })

  it('clears everything except the market and the location', async () => {
    const sheet = await open({ ...base, query: { ...base.query, amenity_ids: [PARKING], is_furnished: true } })
    await press('Tout effacer')
    await submit()
    expect(sheet.emitted('apply')?.at(-1)).toEqual([{ type: 'rent', location_id: MAKEPE }])
  })

  it('shows the live count for the pending filters, and a neutral label when it is unknown', async () => {
    registerEndpoint('/api/listings', () => ({ data: [], meta: { total: 8 } }))
    await open()
    expect(button('Voir les résultats')).toBeDefined()
    await press('Apartment')
    await vi.waitFor(() => expect(button('Voir 8 logements')).toBeDefined(), { timeout: 2000 })
  })

  it('offers "Meublé" only when renting', async () => {
    await open({ ...base, query: { type: 'sale' } })
    expect(button('Meublé')).toBeUndefined()
  })

  it('reports a close to its parent', async () => {
    const sheet = await open()
    dialog()!.querySelector<HTMLButtonElement>('[aria-label="Fermer les filtres"]')!.click()
    await flushPromises()
    expect(sheet.emitted('close')).toBeTruthy()
  })
})
```

- [ ] **Step 4: Run `npm run test:nuxt` — FAIL.**

- [ ] **Step 5: Implement.**

`app/utils/search-ui.ts`:
```ts
import type { RouteLocationRaw } from 'vue-router'

/** The filter sheet's groups; a chip opens the sheet scrolled to its own. */
export type FilterGroup = 'property_type' | 'price' | 'bedrooms' | 'amenities' | 'sort'

/** An empty-state alternative: what changes, how many results it gives, and where it goes. */
export interface Suggestion { label: string, count: number, to: RouteLocationRaw }
```

`app/components/TopNav.vue`:
```vue
<script setup lang="ts">
/**
 * Home: identity, the three destinations and the account actions on one row.
 * Search and listing pages: identity and account on top, the place being
 * searched on its own full-width row underneath (the default slot) — there the
 * search field is the page's subject, not a nav item.
 */
defineProps<{ variant: 'home' | 'search' }>()
</script>

<template>
  <header :class="['topnav', { 'topnav--stack': variant === 'search' }]">
    <div class="topnav__row">
      <NuxtLink to="/" class="wordmark">DrymHome</NuxtLink>
      <nav v-if="variant === 'home'" class="nav-links" aria-label="Navigation principale">
        <NuxtLink to="/recherche">Explorer</NuxtLink>
        <NuxtLink to="/#agents">Pour les agents</NuxtLink>
        <NuxtLink to="/tarifs">Tarifs</NuxtLink>
      </nav>
      <span class="grow" />
      <BaseButton to="/connexion">Se connecter</BaseButton>
      <BaseButton v-if="variant === 'home'" to="/inscription">Créer un compte</BaseButton>
    </div>
    <slot />
  </header>
</template>

<style scoped>
.topnav{display:flex;align-items:center;gap:var(--space-4);padding:var(--space-3) var(--space-4);background:var(--color-surface);border-bottom:1px solid var(--color-hairline)}
.topnav--stack{flex-direction:column;align-items:stretch;gap:var(--space-3)}
.topnav__row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-4);width:100%}
.wordmark{font-family:var(--font-display);font-weight:700;font-size:var(--text-xl);color:inherit;text-decoration:none}
.nav-links{display:flex;gap:var(--space-4)}
.nav-links a{display:inline-flex;align-items:center;min-height:44px;color:var(--color-muted);text-decoration:none}
@media (max-width:767.98px){.nav-links{display:none}}
@media (max-width:639.98px){.topnav__row{gap:var(--space-2)}}
</style>
```

`app/components/LocationField.vue`:
```vue
<script setup lang="ts">
import type { LocationNode } from '#shared/types/api'

/**
 * Where to search. A native select: thirteen neighbourhoods need no type-ahead
 * (drim-home-fo#9). `name` lets it take part in the home page's plain GET form.
 */
const model = defineModel<string>({ required: true })
const props = withDefaults(defineProps<{ neighbourhoods: LocationNode[], name?: string }>(), { name: undefined })
const sorted = computed(() => [...props.neighbourhoods].sort((a, b) => a.name.localeCompare(b.name, 'fr')))
</script>

<template>
  <label class="input topnav__search">
    <span class="visually-hidden">Quartier</span>
    <select v-model="model" :name="name">
      <option value="">Tout Douala</option>
      <option v-for="hood in sorted" :key="hood.id" :value="hood.id">{{ hood.name }}</option>
    </select>
  </label>
</template>

<style scoped>
.topnav__search{width:100%}
</style>
```

`app/components/FilterBar.vue`:
```vue
<script setup lang="ts">
import type { MarketType } from '#shared/types/api'
import type { NameIndex } from '#shared/utils/labels'
import type { SearchQuery } from '#shared/utils/search-query'
import type { FilterGroup } from '~/utils/search-ui'

/**
 * The sticky filter strip. Each chip states its filter's value when one is
 * set and opens the sheet at that group. Below lg the chips collapse into one
 * "Filtres" button with a count — six chips and a sort do not fit a phone.
 */
const props = defineProps<{ query: SearchQuery, names: NameIndex }>()
const emit = defineEmits<{ open: [group: FilterGroup | null], type: [type: MarketType] }>()

const MARKETS = [{ value: 'rent', label: 'Louer' }, { value: 'sale', label: 'Acheter' }]

const typeChip = computed(() => props.query.property_type_id === undefined ? 'Type' : (props.names.propertyTypes.get(props.query.property_type_id) ?? 'Type'))
const bedroomsChip = computed(() => {
  const label = bedroomsLabel(props.query.min_bedrooms, props.query.max_bedrooms)
  return label === null ? 'Chambres' : label.charAt(0).toUpperCase() + label.slice(1)
})
const furnishedChip = computed(() => props.query.is_furnished === false ? 'Non meublé' : 'Meublé')
const amenitiesChip = computed(() => props.query.amenity_ids?.length ? `Équipements (${props.query.amenity_ids.length})` : 'Équipements')
const count = computed(() => activeFilterCount(props.query))
</script>

<template>
  <div class="filterbar">
    <div class="wrap filters">
      <SegmentedControl :model-value="query.type" name="type" legend="Type d’annonce" :options="MARKETS" @update:model-value="emit('type', $event as MarketType)" />
      <BaseChip :active="query.property_type_id !== undefined" aria-haspopup="dialog" @click="emit('open', 'property_type')">{{ typeChip }}</BaseChip>
      <BaseChip :active="query.min_price !== undefined || query.max_price !== undefined" aria-haspopup="dialog" @click="emit('open', 'price')">{{ priceChipLabel(query) }}</BaseChip>
      <BaseChip :active="query.min_bedrooms !== undefined || query.max_bedrooms !== undefined" aria-haspopup="dialog" @click="emit('open', 'bedrooms')">{{ bedroomsChip }}</BaseChip>
      <BaseChip v-if="query.type === 'rent'" :active="query.is_furnished !== undefined" aria-haspopup="dialog" @click="emit('open', 'amenities')">{{ furnishedChip }}</BaseChip>
      <BaseChip :active="(query.amenity_ids?.length ?? 0) > 0" aria-haspopup="dialog" @click="emit('open', 'amenities')">{{ amenitiesChip }}</BaseChip>
      <span class="grow" />
      <BaseChip aria-haspopup="dialog" @click="emit('open', 'sort')">Tri : {{ sortLabel(query) }}</BaseChip>
      <BaseButton class="filters__sheet" aria-haspopup="dialog" @click="emit('open', null)">
        Filtres <span v-if="count > 0" class="filters__count">{{ count }}</span>
      </BaseButton>
    </div>
  </div>
</template>

<style scoped>
.filterbar{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--color-shell) 92%,transparent);backdrop-filter:blur(6px);border-bottom:1px solid var(--color-hairline)}
.filters{display:flex;gap:var(--space-2);align-items:center;padding-block:var(--space-3)}
.filters .filters__sheet{display:none;flex:none}
.filters__count{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 6px;border-radius:var(--radius-chip);background:var(--color-action);color:var(--color-surface);font-size:var(--text-xs);font-weight:600}
@media (max-width:1023.98px){
  .filters .chip,.filters .grow{display:none}
  .filters .filters__sheet{display:inline-flex}
}
</style>
```

`app/plugins/primevue.ts`:
```ts
import PrimeVue from 'primevue/config'

/**
 * PrimeVue 4.5.5 (MIT), unstyled: it supplies behaviour — focus containment,
 * Escape, scroll locking, focus return — and every pixel comes from our tokens
 * through pass-through classes. Components are imported where they are used,
 * never registered globally. Pinned exactly: npm's `latest` is the
 * commercially licensed 5.x (test/unit/licences.test.ts).
 */
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.use(PrimeVue, { unstyled: true })
})
```

`app/components/FilterSheet.vue`:
```vue
<script setup lang="ts">
import Dialog from 'primevue/dialog'
import type { AmenityCategory, ListingPage, PropertyType } from '#shared/types/api'
import type { SearchQuery } from '#shared/utils/search-query'
import type { FilterGroup } from '~/utils/search-ui'

/**
 * The filter sheet: PrimeVue's Dialog, unstyled and headless (`#container`).
 * PrimeVue brings the behaviour — focus containment, Escape, a dismissable
 * mask, scroll locking and focus returned to the opener — while the markup
 * and every pixel stay ours. Filters are pending until "Voir …" applies them;
 * the button states how many results that will give, so the sheet never sends
 * anyone to an empty page by surprise.
 */
const props = withDefaults(defineProps<{
  open: boolean
  query: SearchQuery
  propertyTypes: PropertyType[]
  amenities: AmenityCategory[]
  focus?: FilterGroup | null
}>(), { focus: null })

const emit = defineEmits<{ close: [], apply: [query: SearchQuery] }>()

const BEDROOMS = [
  { label: 'Studio', min: 0, max: 0 },
  { label: '1', min: 1, max: 1 },
  { label: '2', min: 2, max: 2 },
  { label: '3', min: 3, max: 3 },
  { label: '4+', min: 4, max: undefined },
] as const

const visible = computed({
  get: () => props.open,
  set: (value: boolean) => {
    if (!value) {
      emit('close')
    }
  },
})
const body = ref<HTMLFormElement | null>(null)
const pending = ref<SearchQuery>({ ...props.query })
const count = ref<number | null>(null)
const allAmenities = computed(() => props.amenities.flatMap(category => category.amenities))
const activeLabel = computed(() => {
  const n = activeFilterCount(pending.value)
  return n === 0 ? 'Aucun filtre' : `${n} ${n === 1 ? 'actif' : 'actifs'}`
})
const applyLabel = computed(() => count.value === null ? 'Voir les résultats' : `Voir ${resultHeading(count.value, pending.value.type)}`)

watch(() => props.open, (open) => {
  if (open) {
    pending.value = { ...props.query }
  }
})

/**
 * A headless Dialog gets no initial focus from PrimeVue, so the sheet places
 * it: on the group a chip asked for, else the first control. Deferred one tick
 * on purpose — the Dialog records the opener, to give focus back on close,
 * just after emitting `show`; focusing synchronously here would overwrite it.
 */
function onShow(): void {
  void nextTick(() => {
    const scope = props.focus === null ? body.value : body.value?.querySelector(`[data-group="${props.focus}"]`)
    scope?.querySelector<HTMLElement>('button, input')?.focus()
  })
}

let timer: ReturnType<typeof setTimeout> | undefined
watch(pending, () => {
  clearTimeout(timer)
  timer = setTimeout(refreshCount, 250)
}, { deep: true })
onBeforeUnmount(() => clearTimeout(timer))

async function refreshCount(): Promise<void> {
  try {
    const page = await $fetch<ListingPage>('/api/listings', { query: toFetchQuery(countQuery(pending.value)) })
    count.value = page.meta.total
  } catch {
    count.value = null
  }
}

function toggleType(id: string): void {
  pending.value.property_type_id = pending.value.property_type_id === id ? undefined : id
}

function chooseBedrooms(choice: (typeof BEDROOMS)[number]): void {
  const same = pending.value.min_bedrooms === choice.min && pending.value.max_bedrooms === choice.max
  pending.value.min_bedrooms = same ? undefined : choice.min
  pending.value.max_bedrooms = same ? undefined : choice.max
}

function toggleAmenity(id: string): void {
  const current = pending.value.amenity_ids ?? []
  pending.value.amenity_ids = current.includes(id) ? current.filter(other => other !== id) : [...current, id]
}

function toggleFurnished(): void {
  pending.value.is_furnished = pending.value.is_furnished === true ? undefined : true
}

function setPrice(field: 'min_price' | 'max_price', event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  pending.value[field] = raw === '' ? undefined : Number(raw)
}

function chooseSort(choice: (typeof SORT_CHOICES)[number]): void {
  pending.value.sort_by = choice.sort_by
  pending.value.sort_direction = choice.sort_direction
}

function clearAll(): void {
  pending.value = { type: props.query.type, location_id: props.query.location_id }
}

function apply(): void {
  emit('apply', compactQuery(pending.value))
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    dismissable-mask
    block-scroll
    :draggable="false"
    aria-labelledby="filtersheet-title"
    :pt="{ mask: { class: 'filtersheet-mask' }, root: { class: 'filtersheet' } }"
    @show="onShow"
  >
    <template #container="{ closeCallback }">
      <form ref="body" class="filtersheet__body" @submit.prevent="apply">
        <span class="filtersheet__grip" aria-hidden="true" />
        <div class="row-between">
          <h2 id="filtersheet-title">Filtres</h2>
          <span class="meta">{{ activeLabel }}</span>
          <BaseButton variant="ghost" aria-label="Fermer les filtres" @click="closeCallback">✕</BaseButton>
        </div>

        <fieldset class="fgroup" data-group="property_type">
          <legend class="fgroup__label">Type de bien</legend>
          <div class="chips">
            <BaseChip v-for="type in propertyTypes" :key="type.id" toggle :active="pending.property_type_id === type.id" @click="toggleType(type.id)">{{ type.name }}</BaseChip>
          </div>
        </fieldset>

        <fieldset class="fgroup" data-group="price">
          <legend class="fgroup__label">{{ pending.type === 'rent' ? 'Prix par mois' : 'Prix' }}</legend>
          <div class="range">
            <label class="input"><span class="visually-hidden">Prix minimum, en FCFA</span>
              <input type="number" inputmode="numeric" min="0" step="5000" placeholder="Minimum" :value="pending.min_price ?? ''" @input="setPrice('min_price', $event)">
            </label>
            <span class="meta">à</span>
            <label class="input"><span class="visually-hidden">Prix maximum, en FCFA</span>
              <input type="number" inputmode="numeric" min="0" step="5000" placeholder="Maximum" :value="pending.max_price ?? ''" @input="setPrice('max_price', $event)">
            </label>
          </div>
        </fieldset>

        <fieldset class="fgroup" data-group="bedrooms">
          <legend class="fgroup__label">Chambres</legend>
          <div class="chips">
            <BaseChip v-for="choice in BEDROOMS" :key="choice.label" toggle :active="pending.min_bedrooms === choice.min && pending.max_bedrooms === choice.max" @click="chooseBedrooms(choice)">{{ choice.label }}</BaseChip>
          </div>
        </fieldset>

        <fieldset class="fgroup" data-group="amenities">
          <legend class="fgroup__label">Équipements</legend>
          <div class="chips">
            <BaseChip v-if="pending.type === 'rent'" toggle :active="pending.is_furnished === true" @click="toggleFurnished">Meublé</BaseChip>
            <BaseChip v-for="amenity in allAmenities" :key="amenity.id" toggle :active="pending.amenity_ids?.includes(amenity.id) ?? false" @click="toggleAmenity(amenity.id)">{{ amenity.name }}</BaseChip>
          </div>
        </fieldset>

        <fieldset class="fgroup" data-group="sort">
          <legend class="fgroup__label">Trier par</legend>
          <div class="chips">
            <BaseChip v-for="choice in SORT_CHOICES" :key="choice.value" toggle :active="sortLabel(pending) === choice.label" @click="chooseSort(choice)">{{ choice.label }}</BaseChip>
          </div>
        </fieldset>

        <hr class="hairline">
        <div class="sheet-actions">
          <BaseButton variant="ghost" @click="clearAll">Tout effacer</BaseButton>
          <BaseButton variant="primary" type="submit">{{ applyLabel }}</BaseButton>
        </div>
      </form>
    </template>
  </Dialog>
</template>

<style>
/* Not scoped: PrimeVue renders the mask and the panel itself, teleported to <body>. */
.filtersheet-mask{position:fixed;inset:0;display:flex;align-items:flex-end;justify-content:center;background:color-mix(in srgb,var(--color-ink) 45%,transparent)}
.filtersheet{display:flex;flex-direction:column;width:100%;max-width:640px;max-height:min(86vh,860px);border-radius:var(--radius-card) var(--radius-card) 0 0;background:var(--color-surface);color:var(--color-ink);box-shadow:var(--shadow-overlay)}
</style>

<style scoped>
.filtersheet__body{display:grid;gap:var(--space-4);min-height:0;overflow:auto;padding:var(--space-4) var(--space-4) 0}
.filtersheet__grip{width:36px;height:4px;border-radius:var(--radius-chip);background:var(--color-hairline);justify-self:center}
.fgroup{display:grid;gap:var(--space-2);margin:0;padding:0;border:0;min-inline-size:0}
.fgroup__label{padding:0;font-weight:600;font-size:var(--text-sm)}
.range{display:flex;align-items:center;gap:var(--space-2)}
.range .input{flex:1}
.sheet-actions{position:sticky;bottom:0;display:flex;gap:var(--space-3);align-items:center;background:var(--color-surface);padding-block:var(--space-3) calc(var(--space-3) + env(safe-area-inset-bottom,0px))}
.sheet-actions .btn--primary{flex:1}
</style>
```

- [ ] **Step 6: Run `npm run test:nuxt` — PASS.** The Dialog teleports to `<body>`, which is why the sheet's tests query `document` rather than the wrapper; the Escape key and focus return are proven in the browser (Task 13). Prove: remove the location from `clearAll()` and watch the "clears everything except" test fail; restore.

- [ ] **Step 7: Commit**

```bash
git add app package.json package-lock.json test/unit/licences.test.ts test/nuxt/filters.test.ts
git commit -m "feat(search): top navigation, location field, filter bar and a PrimeVue filter sheet

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: `EmptyState` and `FixtureNotice`

**Files:**
- Create: `app/components/EmptyState.vue`, `app/components/FixtureNotice.vue`
- Test: `test/nuxt/empty-state.test.ts`

**Interfaces:**
- Consumes: `Suggestion` from `app/utils/search-ui.ts` (Task 9).
- Produces: `<EmptyState :type :description :relaxations="Suggestion[]" :neighbours="Suggestion[]" :alert-to>`; `<FixtureNotice>`.

- [ ] **Step 1: Write the failing test** — `test/nuxt/empty-state.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import EmptyState from '~/components/EmptyState.vue'

const props = {
  type: 'rent' as const,
  description: 'Vous cherchez : 2 chambres · meublé · Bonapriso · moins de 60\u202F000 FCFA par mois. Aucune annonce ne réunit ces quatre critères aujourd’hui.',
  relaxations: [{ label: 'Jusqu’à 90\u202F000 FCFA', count: 9, to: '/recherche?max_price=90000' }],
  neighbours: [{ label: 'Bonanjo', count: 6, to: '/recherche?location_id=b' }, { label: 'Akwa', count: 7, to: '/recherche?location_id=a' }],
  alertTo: '/connexion',
}

describe('EmptyState', () => {
  it('always offers a way forward, with the count each one gives', async () => {
    const empty = await mountSuspended(EmptyState, { props })
    expect(empty.find('h2').text()).toBe('Aucun logement ne correspond')
    const links = empty.findAll('a').map(link => link.text())
    expect(links).toEqual(['Jusqu’à 90\u202F000 FCFA · 9 logements', 'Bonanjo · 6', 'Akwa · 7', 'Créer une alerte'])
  })

  it('drops a group with nothing to offer instead of showing an empty heading', async () => {
    const empty = await mountSuspended(EmptyState, { props: { ...props, relaxations: [], neighbours: [] } })
    expect(empty.text()).not.toContain('Retirez un critère')
    expect(empty.text()).not.toContain('quartier voisin')
  })

  it('speaks of biens when the search is a sale', async () => {
    const empty = await mountSuspended(EmptyState, { props: { ...props, type: 'sale' } })
    expect(empty.find('h2').text()).toBe('Aucun bien ne correspond')
  })
})
```

- [ ] **Step 2: Run — FAIL.**

- [ ] **Step 3: Implement.**

`app/components/EmptyState.vue`:
```vue
<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import type { MarketType } from '#shared/types/api'
import type { Suggestion } from '~/utils/search-ui'

/**
 * At launch the catalogue is thin and the filter space wide, so this is a
 * likely first result, not an edge case (Phase A). It always offers a way
 * forward: drop the criterion that costs the most, or move one neighbourhood.
 */
defineProps<{
  type: MarketType
  description: string
  relaxations: Suggestion[]
  neighbours: Suggestion[]
  alertTo: RouteLocationRaw
}>()
</script>

<template>
  <section class="empty" aria-labelledby="empty-title">
    <h2 id="empty-title">{{ type === 'rent' ? 'Aucun logement ne correspond' : 'Aucun bien ne correspond' }}</h2>
    <p class="empty__why">{{ description }}</p>

    <div v-if="relaxations.length > 0" class="fgroup">
      <h3 class="fgroup__label">Retirez un critère</h3>
      <div class="suggestions">
        <BaseButton v-for="item in relaxations" :key="item.label" :to="item.to">{{ item.label }} · {{ resultHeading(item.count, type) }}</BaseButton>
      </div>
    </div>

    <div v-if="neighbours.length > 0" class="fgroup">
      <h3 class="fgroup__label">Ou regardez un quartier voisin</h3>
      <div class="suggestions">
        <BaseButton v-for="item in neighbours" :key="item.label" :to="item.to">{{ item.label }} · {{ item.count }}</BaseButton>
      </div>
    </div>

    <p class="empty__why">Vous pouvez aussi être prévenu dès qu’une annonce correspond.</p>
    <div><BaseButton variant="primary" :to="alertTo">Créer une alerte</BaseButton></div>
  </section>
</template>

<style scoped>
.empty{display:grid;gap:var(--space-4);max-width:56ch;padding-block:var(--space-6)}
.empty h2{font-size:var(--text-xl)}
.empty__why{margin:0;color:var(--color-muted)}
.fgroup{display:grid;gap:var(--space-2)}
.fgroup__label{margin:0;font-family:var(--font-ui);font-size:var(--text-sm);font-weight:600}
.suggestions{display:flex;flex-wrap:wrap;gap:var(--space-2)}
</style>
```

`app/components/FixtureNotice.vue`:
```vue
<script setup lang="ts">
/**
 * Phase B only. The server routes serve captured responses; a filter
 * combination that was not captured has no answer. Says so plainly rather than
 * pretending the search is empty. Deleted at integration.
 */
</script>

<template>
  <div class="fixture-notice" role="status">
    <p><b>Données de démonstration.</b> Cette combinaison de filtres n’a pas été capturée pour la Phase B. Essayez une autre recherche, ou <NuxtLink to="/recherche">revenez à toutes les annonces</NuxtLink>.</p>
  </div>
</template>

<style scoped>
.fixture-notice{margin-block:var(--space-6);padding:var(--space-4);border:1px dashed var(--color-border-control);border-radius:var(--radius-card);background:var(--color-surface);max-width:60ch}
.fixture-notice p{margin:0}
.fixture-notice a{color:var(--color-action)}
</style>
```

- [ ] **Step 4: Run — PASS.** Prove: change `v-if="relaxations.length > 0"` to `v-if="true"` and watch the empty-group test fail; restore.

- [ ] **Step 5: Commit**

```bash
git add app test/nuxt/empty-state.test.ts
git commit -m "feat(search): empty state that always offers a way forward

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: `MapPanel`

**Files:**
- Create: `app/components/MapPanel.vue`
- Modify: `nuxt.config.ts`
- Test: `test/nuxt/map-panel.test.ts`

**Interfaces:**
- Consumes: `formatPinPrice`, `formatPrice`, `useHoveredListing`, runtime config `public.mapStyleUrl`.
- Produces: `<MapPanel :pins="MapPin[]" :center="[lng, lat]" :zoom @select(id)>` — renders only on the client (wrap it in `<ClientOnly>` with a same-sized fallback).

- [ ] **Step 1: Runtime config** — in `nuxt.config.ts`, above `export default`:

```ts
/**
 * The map style is configuration, never a literal (drim-home-fo#3). Phase B
 * default: OpenFreeMap's no-key vector style. Read at build time because the
 * CSP must list the same origin.
 */
const mapStyleUrl = process.env.NUXT_PUBLIC_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/positron'
```

and inside the config: `runtimeConfig: { public: { mapStyleUrl } },`.

- [ ] **Step 2: Write the failing test** — `test/nuxt/map-panel.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import MapPanel from '~/components/MapPanel.vue'
import { useHoveredListing } from '~/composables/useHoveredListing'
import type { MapPin } from '#shared/types/api'

const created: HTMLElement[] = []
let failConstruction = false

vi.mock('maplibre-gl', () => {
  class FakeMap {
    private handlers = new Map<string, Array<() => void>>()
    constructor() {
      if (failConstruction) {
        throw new Error('WebGL unavailable')
      }
      queueMicrotask(() => this.handlers.get('load')?.forEach(handler => handler()))
    }

    on(event: string, handler: () => void) {
      this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler])
      return this
    }

    getBounds() {
      return { contains: () => true }
    }

    isStyleLoaded() {
      return true
    }

    resize() {}
    remove() {}
  }
  class FakeMarker {
    private element: HTMLElement
    constructor(options: { element: HTMLElement }) {
      this.element = options.element
      created.push(options.element)
    }

    setLngLat() {
      return this
    }

    addTo() {
      return this
    }

    remove() {}
    getElement() {
      return this.element
    }
  }
  return { Map: FakeMap, Marker: FakeMarker }
})

const pin = (id: string, price: string): MapPin => ({
  id, lat: '4.05', lng: '9.70', price, currency: 'XAF', type: 'rent', title: 't', bedrooms: 1, is_furnished: false, property_type: 'Apartment', price_label: 'x', image: null,
})

describe('MapPanel', () => {
  it('draws one French-priced pin per listing in view', async () => {
    created.length = 0
    failConstruction = false
    await mountSuspended(MapPanel, { props: { pins: [pin('a', '120000.00'), pin('b', '18500000.00')], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(created.map(element => element.textContent)).toEqual(['120k', '18,5M']))
  })

  it('highlights the pin of the hovered tile', async () => {
    created.length = 0
    failConstruction = false
    await mountSuspended(MapPanel, { props: { pins: [pin('a', '120000.00')], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(created).toHaveLength(1))
    useHoveredListing().value = 'a'
    await vi.waitFor(() => expect(created[0].classList.contains('pin--hot')).toBe(true))
  })

  it('says so, and leaves the list alone, when the map cannot start', async () => {
    failConstruction = true
    const panel = await mountSuspended(MapPanel, { props: { pins: [], center: [9.7, 4.05], zoom: 12 } })
    await vi.waitFor(() => expect(panel.find('.mappanel__error').text()).toBe('La carte n’a pas pu se charger. La liste reste à jour.'))
  })
})
```

- [ ] **Step 3: Run — FAIL.**

- [ ] **Step 4: `app/components/MapPanel.vue`**

```vue
<script setup lang="ts">
import type { Map as MapLibreMap, Marker } from 'maplibre-gl'
import type { MapPin } from '#shared/types/api'
import 'maplibre-gl/dist/maplibre-gl.css'

/**
 * WebGL cannot render during SSR, so the map mounts after hydration inside a
 * box already sized to its final dimensions (the page wraps it in ClientOnly
 * with a same-size fallback). MapLibre is imported on demand, keeping it out
 * of every page's initial JavaScript. Only pins inside the current view get a
 * DOM marker, which keeps 500 pins workable on a phone. Below xl the panel
 * starts hidden and is revealed by the "Carte" button, so it watches its own
 * size: MapLibre only tracks the window, and a map created at zero size
 * stays blank until told to resize.
 */
const props = defineProps<{ pins: MapPin[], center: [number, number], zoom: number }>()
const emit = defineEmits<{ select: [id: string] }>()

const { public: { mapStyleUrl } } = useRuntimeConfig()
const hovered = useHoveredListing()
const container = ref<HTMLDivElement | null>(null)
const failed = ref(false)

let map: MapLibreMap | null = null
let MarkerClass: typeof Marker | null = null
let resizer: ResizeObserver | null = null
const markers = new Map<string, Marker>()

function pinElement(pin: MapPin): HTMLElement {
  const element = document.createElement('button')
  element.type = 'button'
  element.className = 'pin'
  element.textContent = formatPinPrice(pin.price)
  const price = formatPrice(pin.price, pin.type)
  element.setAttribute('aria-label', `${price.amount} ${price.unit}, voir l’annonce`)
  element.addEventListener('click', () => emit('select', pin.id))
  return element
}

function renderMarkers(): void {
  if (map === null || MarkerClass === null) {
    return
  }
  const bounds = map.getBounds()
  const visible = new Set<string>()
  for (const pin of props.pins) {
    const position: [number, number] = [Number(pin.lng), Number(pin.lat)]
    if (!bounds.contains(position)) {
      continue
    }
    visible.add(pin.id)
    if (!markers.has(pin.id)) {
      const marker = new MarkerClass({ element: pinElement(pin) }).setLngLat(position).addTo(map)
      marker.getElement().classList.toggle('pin--hot', hovered.value === pin.id)
      markers.set(pin.id, marker)
    }
  }
  for (const [id, marker] of markers) {
    if (!visible.has(id)) {
      marker.remove()
      markers.delete(id)
    }
  }
}

onMounted(async () => {
  try {
    const maplibre = await import('maplibre-gl')
    MarkerClass = maplibre.Marker
    map = new maplibre.Map({
      container: container.value as HTMLDivElement,
      style: mapStyleUrl,
      center: props.center,
      zoom: props.zoom,
      // City scale only: below zoom 9 the style switches to raster relief tiles.
      minZoom: 9,
      maxZoom: 17,
      dragRotate: false,
      attributionControl: { compact: true },
    })
    map.on('load', renderMarkers)
    map.on('moveend', renderMarkers)
    map.on('error', () => {
      if (map !== null && !map.isStyleLoaded()) {
        failed.value = true
      }
    })
    if (typeof ResizeObserver !== 'undefined' && container.value !== null) {
      resizer = new ResizeObserver(() => map?.resize())
      resizer.observe(container.value)
    }
  } catch {
    failed.value = true
  }
})

watch(() => props.pins, () => {
  markers.forEach(marker => marker.remove())
  markers.clear()
  renderMarkers()
})

watch(hovered, (id, previous) => {
  if (previous) {
    markers.get(previous)?.getElement().classList.remove('pin--hot')
  }
  if (id) {
    markers.get(id)?.getElement().classList.add('pin--hot')
  }
})

onBeforeUnmount(() => {
  resizer?.disconnect()
  map?.remove()
  map = null
  markers.clear()
})
</script>

<template>
  <div class="mappanel">
    <div ref="container" class="mappanel__canvas" role="region" aria-label="Carte des annonces" />
    <p v-if="failed" class="mappanel__error" role="status">La carte n’a pas pu se charger. La liste reste à jour.</p>
  </div>
</template>

<style>
/* Not scoped: MapLibre creates the pin elements outside Vue's render. */
.mappanel{position:relative;height:100%;min-height:320px;border-radius:var(--radius-card);border:1px solid var(--color-hairline);overflow:hidden;background:#F2EDE5}
.mappanel__canvas{position:absolute;inset:0}
.mappanel__error{position:absolute;inset:auto var(--space-3) var(--space-3);margin:0;padding:var(--space-2) var(--space-3);border-radius:var(--radius-input);background:var(--color-surface);color:var(--color-ink);font-size:var(--text-sm)}
.pin{padding:4px var(--space-2);border:0;border-radius:var(--radius-chip);background:var(--color-action);color:var(--color-surface);font:600 var(--text-xs)/1.4 var(--font-ui);font-variant-numeric:tabular-nums;cursor:pointer}
.pin--hot{background:var(--color-surface);color:var(--color-action);outline:2px solid var(--color-action);position:relative;z-index:1}
</style>
```

- [ ] **Step 5: Run `npm run test:nuxt` — PASS.** Prove: remove `failed.value = true` from the `catch` and watch the failure test time out red; restore.

- [ ] **Step 6: Commit**

```bash
git add app/components/MapPanel.vue nuxt.config.ts test/nuxt/map-panel.test.ts
git commit -m "feat(map): client-only MapLibre panel with French price pins and hover sync

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Home page `/`

**Files:**
- Create: `app/composables/useReferenceData.ts`
- Modify: `app/pages/index.vue` (replace the placeholder)
- Test: `test/browser/support.ts`, `test/browser/home.spec.ts`

**Interfaces:**
- Produces: `useReferenceData(): Promise<{ tree: ComputedRef<LocationNode[]>, propertyTypes: ComputedRef<PropertyType[]>, amenities: ComputedRef<AmenityCategory[]>, names: ComputedRef<NameIndex> }>`; browser helpers in `test/browser/support.ts`.

- [ ] **Step 1: Browser test helpers** — `test/browser/support.ts`:

```ts
import { readFileSync } from 'node:fs'
import type { ListingPage, LocationNode, PropertyType } from '../../shared/types/api'
import { neighbourhoods, toRouteQuery, type SearchQuery } from '../../shared/utils/search-query'

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../../fixtures/${path}`, import.meta.url), 'utf8')) as T

export const tree = read<{ data: LocationNode[] }>('locations-tree.json').data
export const propertyTypes = read<{ data: PropertyType[] }>('property-types.json').data
export const firstRentListing = read<ListingPage>('listings/index/rent.p1.json').data[0]
export const firstSaleListing = read<ListingPage>('listings/index/sale.p1.json').data[0]

export function locationId(name: string): string {
  const hood = neighbourhoods(tree).find(node => node.name === name)
  if (!hood) {
    throw new Error(`No neighbourhood ${name}`)
  }
  return hood.id
}

export function typeId(name: string): string {
  const type = propertyTypes.find(item => item.name === name)
  if (!type) {
    throw new Error(`No property type ${name}`)
  }
  return type.id
}

export function searchPath(query: SearchQuery): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(toRouteQuery(query))) {
    for (const item of Array.isArray(value) ? value : [value]) {
      params.append(key, item)
    }
  }
  return `/recherche?${params.toString()}`
}

export const EMPTY_SEARCH: SearchQuery = {
  type: 'rent', location_id: locationId('Bonapriso'), min_bedrooms: 2, max_bedrooms: 2, is_furnished: true, max_price: 60000,
}
```

- [ ] **Step 2: Write the failing browser test** — `test/browser/home.spec.ts`:

```ts
import { expect, test } from '@playwright/test'
import { locationId } from './support'

test.describe('home, rendered on the server', () => {
  test.use({ javaScriptEnabled: false })

  test('shows the pitch, the search and this week’s listings with no JavaScript', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trouvez un logement sans mauvaise surprise')
    await expect(page.locator('.tile')).toHaveCount(8)
    await expect(page.locator('.tile .score').first()).toHaveText(/^Confiance \d+$/)
  })
})

test('a neighbourhood chip opens that neighbourhood’s rentals', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Akwa', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`location_id=${locationId('Akwa')}`))
})

test('the search form takes you to matching results', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Quartier').selectOption({ label: 'Makepe' })
  await page.getByRole('button', { name: 'Rechercher' }).click()
  await expect(page).toHaveURL(/\/recherche\?.*location_id=/)
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText(/^196\slogements$/)
})
```

- [ ] **Step 3: Build and run — FAIL** (`npm run build > /tmp/build.log 2>&1; npm run test:browser -- home`).

- [ ] **Step 4: `app/composables/useReferenceData.ts`**

```ts
import type { AmenityCategory, DataEnvelope, LocationNode, PropertyType } from '#shared/types/api'

/**
 * The location tree, property types and amenities, fetched once per page load
 * under fixed keys so every page and component shares one copy.
 */
export async function useReferenceData() {
  const [tree, types, amenities] = await Promise.all([
    useFetch<DataEnvelope<LocationNode[]>>('/api/locations/tree', { key: 'ref:tree' }),
    useFetch<DataEnvelope<PropertyType[]>>('/api/property-types', { key: 'ref:property-types' }),
    useFetch<DataEnvelope<AmenityCategory[]>>('/api/amenities', { key: 'ref:amenities' }),
  ])
  const treeData = computed(() => tree.data.value?.data ?? [])
  const propertyTypes = computed(() => types.data.value?.data ?? [])
  const amenityData = computed(() => amenities.data.value?.data ?? [])
  const names = computed(() => buildNameIndex(treeData.value, propertyTypes.value, amenityData.value))
  return { tree: treeData, propertyTypes, amenities: amenityData, names }
}
```

- [ ] **Step 5: `app/pages/index.vue`**

```vue
<script setup lang="ts">
import type { ListingPage, MarketType } from '#shared/types/api'

/**
 * Text hero on bone paper — no photographic hero: a large image is the wrong
 * first request on paid mobile data, and the feed below is the real draw
 * (Phase A). The search form is a plain GET form, so it works before
 * JavaScript arrives; with JavaScript it navigates without a reload.
 */
useSeoMeta({
  title: 'DrymHome — Trouvez un logement sans mauvaise surprise',
  description: 'Location et vente à Douala. L’identité de chaque agent est vérifiée par une personne et chaque visite est enregistrée.',
})

const [{ data: latest }, reference] = await Promise.all([
  useFetch<ListingPage>('/api/listings', { key: 'home:latest', query: toFetchQuery({ type: 'rent', per_page: HOME_PER_PAGE }) }),
  useReferenceData(),
])

const BUDGETS: Record<MarketType, number[]> = {
  rent: [50_000, 100_000, 150_000, 250_000],
  sale: [20_000_000, 50_000_000, 100_000_000],
}
const MARKETS = [{ value: 'rent', label: 'Louer' }, { value: 'sale', label: 'Acheter' }]

const form = reactive({ location_id: '', type: 'rent' as MarketType, property_type_id: '', max_price: '' })
watch(() => form.type, () => {
  form.max_price = ''
})

const chips = computed(() => topNeighbourhoods(reference.tree.value, 6))
const hoods = computed(() => neighbourhoods(reference.tree.value))

async function search(): Promise<void> {
  await navigateTo({ path: '/recherche', query: toRouteQuery(parseSearchQuery({ ...form })) })
}
</script>

<template>
  <div>
    <TopNav variant="home" />

    <section class="hero wrap">
      <p class="eyebrow">Douala</p>
      <h1>Trouvez un logement sans mauvaise surprise</h1>
      <p class="lede">L’identité de chaque agent est vérifiée par une personne. Chaque visite est enregistrée. Les avis viennent uniquement de personnes qui ont visité.</p>

      <BaseCard as="form" class="searchbar" action="/recherche" method="get" role="search" @submit.prevent="search">
        <LocationField v-model="form.location_id" :neighbourhoods="hoods" name="location_id" />
        <SegmentedControl v-model="form.type" name="type" legend="Louer ou acheter" :options="MARKETS" />
        <label class="input">
          <span class="visually-hidden">Type de bien</span>
          <select v-model="form.property_type_id" name="property_type_id">
            <option value="">Tous les types</option>
            <option v-for="type in reference.propertyTypes.value" :key="type.id" :value="type.id">{{ type.name }}</option>
          </select>
        </label>
        <label class="input">
          <span class="visually-hidden">Budget</span>
          <select v-model="form.max_price" name="max_price">
            <option value="">Tous budgets</option>
            <option v-for="budget in BUDGETS[form.type]" :key="budget" :value="String(budget)">Jusqu’à {{ formatAmount(budget) }} FCFA</option>
          </select>
        </label>
        <BaseButton variant="primary" type="submit">Rechercher</BaseButton>
      </BaseCard>

      <nav class="chips home-chips" aria-label="Quartiers populaires">
        <BaseChip v-for="hood in chips" :key="hood.id" :to="{ path: '/recherche', query: toRouteQuery({ type: 'rent', location_id: hood.id }) }">{{ hood.name }}</BaseChip>
      </nav>
    </section>

    <section class="wrap latest" aria-labelledby="latest-title">
      <div class="row-between">
        <h2 id="latest-title">Nouveautés cette semaine</h2>
        <BaseButton variant="ghost" :to="{ path: '/recherche', query: { type: 'rent' } }">Tout voir</BaseButton>
      </div>
      <div class="masonry">
        <ListingTile v-for="(listing, index) in latest?.data ?? []" :key="listing.id" :listing="listing" :eager="index < 2" />
      </div>
    </section>

    <section class="triptych" aria-label="Ce que DrymHome vérifie">
      <div class="wrap triptych__grid">
        <div>
          <TrustBadge label="Vérifié" />
          <h3>Des agents dont l’identité est vérifiée</h3>
          <p>Une personne contrôle la pièce d’identité de chaque agent avant la mise en ligne de ses annonces.</p>
        </div>
        <div>
          <TrustBadge label="Enregistré" />
          <h3>Des visites enregistrées</h3>
          <p>Les deux parties confirment que la visite a eu lieu. Les absences comptent dans le score de confiance.</p>
        </div>
        <div>
          <TrustBadge label="Authentique" />
          <h3>Des avis après visite</h3>
          <p>Seule une personne ayant réellement visité peut laisser un avis sur l’agent.</p>
        </div>
      </div>
    </section>

    <section id="agents" class="wrap agents-band">
      <div>
        <p class="eyebrow">Pour les agents</p>
        <h2>Publiez vos biens gratuitement</h2>
        <p class="lede">Préparez vos annonces dès aujourd’hui. Elles passent en ligne une fois votre identité validée.</p>
      </div>
      <BaseButton variant="primary" to="/inscription?role=agent">Créer un compte agent</BaseButton>
    </section>

    <footer class="footer wrap">
      <span class="wordmark">DrymHome</span>
      <span class="meta">Conditions · Confidentialité · Aide</span>
    </footer>
  </div>
</template>

<style scoped>
.hero{padding-block:var(--space-7) var(--space-6)}
.hero h1{font-size:var(--text-4xl);margin:var(--space-2) 0 0;max-width:16ch}
.searchbar{display:flex;flex-wrap:wrap;gap:var(--space-2);padding:var(--space-2);margin-top:var(--space-5)}
.searchbar .input{flex:1 1 140px}
.searchbar :deep(.topnav__search){width:auto;flex:1 1 180px}
.home-chips{margin-top:var(--space-4)}
.latest .masonry{margin-top:var(--space-4)}
.triptych{background:var(--color-surface);border-block:1px solid var(--color-hairline);margin-top:var(--space-7);padding-block:var(--space-6)}
.triptych__grid{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--space-5)}
.triptych p{color:var(--color-muted);margin:0}
.agents-band{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-4);padding-block:var(--space-7)}
.footer{display:flex;flex-wrap:wrap;gap:var(--space-3);align-items:center;justify-content:space-between;padding-block:var(--space-5);border-top:1px solid var(--color-hairline)}
.wordmark{font-family:var(--font-display);font-weight:700;font-size:var(--text-xl)}
@media (max-width:1023.98px){.triptych__grid{grid-template-columns:1fr;gap:var(--space-4)}}
@media (max-width:767.98px){
  .hero h1{font-size:var(--text-3xl)}
  .searchbar{flex-direction:column}
  .searchbar > *,.searchbar :deep(.topnav__search){width:100%}
}
@media (max-width:639.98px){
  .hero{padding-block:var(--space-5)}
  .hero h1{font-size:var(--text-2xl)}
}
</style>
```

- [ ] **Step 6: Build and run the browser test — PASS.** Prove the no-JavaScript test is real: temporarily wrap the masonry in `<ClientOnly>` and watch the tile count fail; restore.

- [ ] **Step 7: Commit**

```bash
git add app test/browser
git commit -m "feat(home): server-rendered home page with a no-JavaScript search form

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Search page `/recherche`

**Files:**
- Create: `app/pages/recherche.vue`
- Test: `test/browser/search.spec.ts`

**Interfaces:**
- Consumes: everything from Tasks 4–12.
- Produces: the feed, sale feed, filter sheet, empty state and map behind one route; the URL is the whole state.

- [ ] **Step 1: Write the failing browser tests** — `test/browser/search.spec.ts`:

```ts
import { expect, type Page, test } from '@playwright/test'
import { EMPTY_SEARCH, locationId, searchPath, typeId } from './support'

const heading = (page: Page) => page.getByRole('heading', { level: 2 }).first()
const BLANK_STYLE = { version: 8, sources: {}, layers: [{ id: 'paper', type: 'background', paint: { 'background-color': '#F2EDE5' } }] }

// Never depend on the real tile server: every test gets a blank local style.
// A test that needs another answer adds its own route, which takes precedence.
test.beforeEach(async ({ page }) => {
  await page.route('**/styles/positron', route => route.fulfill({ json: BLANK_STYLE }))
})

test.describe('rendered on the server', () => {
  test.use({ javaScriptEnabled: false })

  test('states the exact count and lists the first page', async ({ page }) => {
    await page.goto('/recherche?type=rent')
    await expect(heading(page)).toHaveText(/^4\s285\slogements$/)
    await expect(page.locator('.tile')).toHaveCount(24)
  })
})

test('switching to buying shows sales, priced without /mois', async ({ page }) => {
  await page.goto('/recherche?type=rent')
  await page.getByText('Acheter', { exact: true }).click()
  await expect(heading(page)).toHaveText(/^715\sbiens à vendre$/)
  await expect(page.locator('main')).not.toContainText('mois')
})

test('the filter sheet applies a type and a bedroom count', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto(searchPath({ type: 'rent', location_id: locationId('Makepe') }))
  await expect(heading(page)).toHaveText(/^196\slogements$/)
  await page.getByRole('button', { name: /^Filtres/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Filtres' })
  await sheet.getByRole('button', { name: 'Apartment', exact: true }).click()
  await sheet.getByRole('button', { name: '1', exact: true }).click()
  await expect(sheet.getByRole('button', { name: 'Voir 8 logements' })).toBeVisible()
  await sheet.getByRole('button', { name: 'Voir 8 logements' }).click()
  await expect(page).toHaveURL(new RegExp(`property_type_id=${typeId('Apartment')}`))
  await expect(heading(page)).toHaveText(/^8\slogements$/)
})

test('Escape closes the sheet and returns focus to the button that opened it', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/recherche?type=rent')
  const opener = page.getByRole('button', { name: /^Filtres/ })
  await opener.click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Filtres' })).toBeHidden()
  await expect(opener).toBeFocused()
})

test('an empty search offers the alternatives that exist', async ({ page }) => {
  await page.goto(searchPath(EMPTY_SEARCH))
  await expect(page.getByRole('heading', { name: 'Aucun logement ne correspond' })).toBeVisible()
  await expect(page.getByRole('link', { name: /^Jusqu’à 90\s000 FCFA · 9 logements$/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Bonanjo · 6' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Akwa · 7' })).toBeVisible()
  await expect(page.getByRole('link', { name: /New Bell/ })).toHaveCount(0)
  await page.getByRole('link', { name: 'Bonanjo · 6' }).click()
  await expect(heading(page)).toHaveText(/^6\slogements$/)
})

test('a hand-edited URL falls back to a valid search', async ({ page }) => {
  await page.goto('/recherche?type=foo&min_bedrooms=-1&page=abc&amenity_ids=nope')
  await expect(heading(page)).toHaveText(/^4\s285\slogements$/)
})

test('an uncaptured combination says so instead of failing', async ({ page }) => {
  const response = await page.goto('/recherche?type=rent&min_bedrooms=7')
  expect(response?.status()).toBe(200)
  await expect(page.locator('.fixture-notice')).toContainText('n’a pas été capturée')
})

test('the map shows pins and follows the hovered tile', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/recherche?type=rent')
  await expect(page.locator('.mappanel canvas')).toBeVisible()
  await expect(page.locator('.pin').first()).toBeVisible()
  const tile = page.locator('.tile-wrap').first()
  await tile.hover()
  await expect(page.locator('.pin--hot')).toHaveCount(1)
})

test('when the map cannot load, the list still works', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.route('**/styles/positron', route => route.abort())
  await page.goto('/recherche?type=rent')
  await expect(page.locator('.mappanel__error')).toHaveText('La carte n’a pas pu se charger. La liste reste à jour.')
  await expect(page.locator('.tile')).toHaveCount(24)
})

test('below xl the Carte button swaps the list for the map', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 })
  await page.goto('/recherche?type=rent')
  await page.getByRole('button', { name: 'Carte' }).click()
  await expect(page.locator('.mappanel canvas')).toBeVisible()
  // Revealed from display:none, the map must have resized to its box, not stayed 0 × 0.
  expect((await page.locator('.mappanel canvas').boundingBox())?.width ?? 0).toBeGreaterThan(300)
  await expect(page.locator('.tile').first()).toBeHidden()
  await page.getByRole('button', { name: 'Liste' }).click()
  await expect(page.locator('.tile').first()).toBeVisible()
})
```

- [ ] **Step 2: Build and run — FAIL** (`/recherche` is a 404).

- [ ] **Step 3: `app/pages/recherche.vue`**

```vue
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

/** The empty state's alternatives, each with the count it would give. */
const { data: suggestions } = await useAsyncData(() => `empty:${toApiQuery(query.value)}`, async () => {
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
    .map((relaxation, index) => ({ label: relaxationLabel(relaxation, current, reference.names.value), count: counts[index], to: { query: toRouteQuery(relaxation.query) } }))
    .filter(item => item.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 2)
  const nearby: Suggestion[] = siblings
    .map((hood, index) => ({ label: hood.name, count: counts[relaxations.length + index], to: { query: toRouteQuery({ ...current, location_id: hood.id, page: undefined }) } }))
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
```

- [ ] **Step 4: Build and run the browser tests — PASS.** Two known ways this can go wrong, both worth checking before reaching for a workaround: if the empty-state counts do not appear after a client-side navigation, the `useAsyncData` getter key is not re-running — check the installed Nuxt docs for reactive keys and add `watch: [query]` if needed; if focus does not return to the "Filtres" button after Escape, something in `FilterSheet`'s `onShow` focused synchronously — PrimeVue records the focus-return target just after emitting `show` (see the comment there).

- [ ] **Step 5: Commit**

```bash
git add app/pages/recherche.vue test/browser/search.spec.ts
git commit -m "feat(search): search page — feed, sale, filter sheet, empty state and map

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: Listing page `/annonce/[id]` and the error page

**Files:**
- Create: `app/pages/annonce/[id].vue`, `app/components/PhotoDialog.vue`, `app/error.vue`
- Test: `test/browser/listing.spec.ts`

**Interfaces:**
- Consumes: `formatPrice`, `formatAmount`, `formatArea`, `availabilityLabel`, `agentDisplayName`, `imagesOf`, `PhotoFrame`, `TrustScore`, `TrustBadge`, `BaseCard`, `BaseChip`, `TopNav`, `LocationField`.
- Consumes: PrimeVue's `Dialog`, installed unstyled in Task 9.
- Produces: `<PhotoDialog :open :images :title @close>`.

- [ ] **Step 1: Write the failing browser tests** — `test/browser/listing.spec.ts`:

```ts
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Listing, ListingPage } from '../../shared/types/api'
import { firstRentListing, firstSaleListing } from './support'

const detail = (id: string): Listing => JSON.parse(readFileSync(new URL(`../../fixtures/listings/show/${id}.json`, import.meta.url), 'utf8')).data
const feed = (file: string): Listing[] => (JSON.parse(readFileSync(new URL(`../../fixtures/listings/index/${file}`, import.meta.url), 'utf8')) as ListingPage).data

test.describe('rendered on the server', () => {
  test.use({ javaScriptEnabled: false })

  test('shows the listing, its price and its agent with no JavaScript', async ({ page }) => {
    const listing = detail(firstRentListing.id)
    await page.goto(`/annonce/${listing.id}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(listing.property.title)
    await expect(page.locator('.booking .tile__price')).toContainText('FCFA/mois')
    await expect(page.locator('.agentcard')).toContainText(`${listing.user.first_name} ${listing.user.last_name.charAt(0)}.`)
  })
})

test('a sale listing is priced without /mois', async ({ page }) => {
  await page.goto(`/annonce/${firstSaleListing.id}`)
  await expect(page.locator('main')).not.toContainText('mois')
})

test('an agent without a trust score shows no score', async ({ page }) => {
  const unscored = [...feed('rent.p1.json'), ...feed('rent.p2.json'), ...feed('sale.p1.json')].find(listing => listing.user.trust === null)
  test.skip(unscored === undefined, 'no unscored agent in the captured pages')
  await page.goto(`/annonce/${unscored!.id}`)
  await expect(page.locator('.agentcard .score')).toHaveCount(0)
  await expect(page.locator('.agentcard')).not.toContainText('Confiance')
})

test('the photo viewer opens with every photo and closes with Escape', async ({ page }) => {
  const listing = detail(firstRentListing.id)
  const photos = listing.property.media.filter(media => media.type === 'image').length
  test.skip(photos <= 3, 'needs more than three photos')
  await page.goto(`/annonce/${listing.id}`)
  await page.getByRole('button', { name: `Voir les ${photos} photos` }).click()
  const viewer = page.getByRole('dialog')
  await expect(viewer.locator('img')).toHaveCount(photos)
  await page.keyboard.press('Escape')
  await expect(viewer).toBeHidden()
})

test('on a phone the price and the request button stay at hand', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto(`/annonce/${firstRentListing.id}`)
  await expect(page.locator('.mobilebar')).toBeVisible()
  await expect(page.locator('.mobilebar').getByRole('link', { name: 'Demander une visite' })).toBeVisible()
})

test('an unknown listing is a French 404, not a server error', async ({ page }) => {
  const response = await page.goto('/annonce/00000000-0000-4000-8000-000000000000')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cette page est introuvable')
})
```

- [ ] **Step 2: Build and run — FAIL.**

- [ ] **Step 3: `app/components/PhotoDialog.vue`**

```vue
<script setup lang="ts">
import Dialog from 'primevue/dialog'
import type { Media } from '#shared/types/api'

/**
 * Every photo of a listing, stacked, in PrimeVue's Dialog — unstyled and
 * headless, like the filter sheet. Focus lands on the close button and goes
 * back to "Voir les … photos" when the viewer closes.
 */
const props = defineProps<{ open: boolean, images: Media[], title: string }>()
const emit = defineEmits<{ close: [] }>()
const head = ref<HTMLElement | null>(null)

const visible = computed({
  get: () => props.open,
  set: (value: boolean) => {
    if (!value) {
      emit('close')
    }
  },
})

/** Deferred one tick so PrimeVue records the opener first (see FilterSheet.vue). */
function onShow(): void {
  void nextTick(() => head.value?.querySelector<HTMLElement>('button')?.focus())
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    dismissable-mask
    block-scroll
    :draggable="false"
    :aria-label="`Photos — ${title}`"
    :pt="{ mask: { class: 'photodialog-mask' }, root: { class: 'photodialog' } }"
    @show="onShow"
  >
    <template #container="{ closeCallback }">
      <div ref="head" class="photodialog__head">
        <b>{{ images.length }} photos</b>
        <BaseButton variant="ghost" aria-label="Fermer les photos" @click="closeCallback">✕</BaseButton>
      </div>
      <div class="photodialog__list">
        <PhotoFrame v-for="image in images" :key="image.id" :media="image" sizes="(min-width: 960px) 928px, 100vw" />
      </div>
    </template>
  </Dialog>
</template>

<style>
/* Not scoped: PrimeVue renders the mask and the panel itself, teleported to <body>. */
.photodialog-mask{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:var(--space-4);background:color-mix(in srgb,var(--color-ink) 70%,transparent)}
.photodialog{display:flex;flex-direction:column;width:min(960px,100%);max-height:92vh;border-radius:var(--radius-card);background:var(--color-surface);color:var(--color-ink);box-shadow:var(--shadow-overlay);overflow:hidden}
</style>

<style scoped>
.photodialog__head{display:flex;justify-content:space-between;align-items:center;padding:var(--space-2) var(--space-4);border-bottom:1px solid var(--color-hairline)}
.photodialog__list{display:grid;gap:var(--space-2);min-height:0;overflow:auto;padding:var(--space-4)}
</style>
```

- [ ] **Step 4: `app/pages/annonce/[id].vue`**

```vue
<script setup lang="ts">
import type { ListingResponse } from '#shared/types/api'

/**
 * The listing. The single primary action is "Demander une visite"; the visit
 * fee is stated as paid directly to the agent, and the trust block says what
 * the platform does and does not do — no money-custody language (Phase A).
 */
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, error } = await useFetch<ListingResponse>(() => `/api/listings/${id.value}`)

if (error.value !== undefined && error.value !== null) {
  throw createError({ statusCode: error.value.statusCode ?? 404, statusMessage: 'Annonce introuvable', fatal: true })
}

const reference = await useReferenceData()
const listing = computed(() => data.value!.data)
const property = computed(() => listing.value.property)
const images = computed(() => imagesOf(property.value.media))
const price = computed(() => formatPrice(listing.value.price, listing.value.type, listing.value.currency.symbol))
const visitFee = computed(() => {
  const fee = Number(listing.value.visit_fee ?? 0)
  return fee > 0 ? `Frais de visite : ${formatAmount(fee)} ${listing.value.currency.symbol}, payés directement à l’agent.` : 'Visite sans frais.'
})
const facts = computed(() => [
  { value: property.value.bedrooms, label: property.value.bedrooms >= 2 ? 'Chambres' : 'Chambre' },
  { value: property.value.bathrooms, label: property.value.bathrooms >= 2 ? 'Salles de bain' : 'Salle de bain' },
  { value: property.value.toilets, label: 'Toilettes' },
].filter(fact => fact.value > 0))
const area = computed(() => formatArea(property.value.size))
const paragraphs = computed(() => (property.value.description ?? '').split(/\n+/).filter(Boolean))
const agent = computed(() => listing.value.user)
const requestVisit = computed(() => `/connexion?redirect=${encodeURIComponent(`/annonce/${listing.value.id}`)}`)
const photosOpen = ref(false)

const location = computed({
  get: () => property.value.location.id,
  set: (locationId: string) => {
    void navigateTo({ path: '/recherche', query: toRouteQuery({ type: listing.value.type, location_id: locationId === '' ? undefined : locationId }) })
  },
})

useSeoMeta({
  title: () => `${property.value.title} · DrymHome`,
  description: () => (property.value.description ?? '').slice(0, 155),
})
</script>

<template>
  <div>
    <TopNav variant="search">
      <LocationField v-model="location" :neighbourhoods="neighbourhoods(reference.tree.value)" />
    </TopNav>

    <main class="wrap">
      <div :class="['gallery', { 'gallery--single': images.length < 3 }]">
        <PhotoFrame class="gallery__hero" :media="images[0]" ratio="auto" sizes="(min-width: 768px) 66vw, 100vw" eager />
        <PhotoFrame v-for="image in images.slice(1, 3)" :key="image.id" :media="image" ratio="auto" sizes="33vw" />
        <BaseButton v-if="images.length > 3" class="gallery__more" @click="photosOpen = true">Voir les {{ images.length }} photos</BaseButton>
      </div>

      <div class="listing">
        <div class="listing__main">
          <h1>{{ property.title }}</h1>
          <p class="meta">{{ property.location.name }} · {{ availabilityLabel(listing.available_from, new Date()) }}</p>

          <div class="facts">
            <BaseCard v-for="fact in facts" :key="fact.label" class="fact"><b>{{ fact.value }}</b><span class="meta">{{ fact.label }}</span></BaseCard>
            <BaseCard v-if="area" class="fact"><b>{{ area }}</b><span class="meta">Surface</span></BaseCard>
          </div>

          <template v-if="property.amenities?.length">
            <h2 class="section-title">Équipements</h2>
            <div class="chips">
              <BaseChip v-for="amenity in property.amenities" :key="amenity.id" as="span">{{ amenity.name }}</BaseChip>
            </div>
          </template>

          <template v-if="paragraphs.length">
            <h2 class="section-title">Description</h2>
            <p v-for="(paragraph, index) in paragraphs" :key="index" class="lede">{{ paragraph }}</p>
          </template>

          <BaseCard class="trustblock">
            <h3>Ce qu’il faut savoir</h3>
            <ul>
              <li><TrustBadge label="Vérifié" /> L’identité de l’agent a été contrôlée par une personne.</li>
              <li><TrustBadge label="Enregistré" /> La visite est enregistrée : vous et l’agent la confirmez.</li>
              <li>Les frais de visite sont <b>payés directement à l’agent</b>. DrymHome ne perçoit jamais cet argent.</li>
            </ul>
          </BaseCard>
        </div>

        <aside class="listing__side">
          <BaseCard class="booking">
            <b class="tile__price">{{ price.amount }} <span class="meta">{{ price.unit }}</span></b>
            <p class="meta">{{ visitFee }}</p>
            <BaseButton class="booking__cta" variant="primary" block :to="requestVisit">Demander une visite</BaseButton>
            <BaseButton block :to="requestVisit">Message</BaseButton>
          </BaseCard>

          <BaseCard class="agentcard">
            <span class="avatar">
              <PhotoFrame v-if="agent.profile?.avatar" :media="agent.profile.avatar" ratio="1 / 1" sizes="48px" decorative />
              <span v-else aria-hidden="true">{{ agent.first_name.charAt(0) }}</span>
            </span>
            <div>
              <b>{{ agentDisplayName(agent) }}</b>
              <div v-if="agent.profile?.agency_name" class="meta">{{ agent.profile.agency_name }}</div>
              <TrustScore :score="agent.trust?.score" />
              <!-- True by invariant — only vetted agents can publish — until the API states it (drim-home#191). -->
              <TrustBadge label="Identité vérifiée" />
            </div>
          </BaseCard>
        </aside>
      </div>
    </main>

    <div class="mobilebar">
      <div><b class="tile__price">{{ price.amount }}</b> <span class="meta">{{ price.unit }}</span></div>
      <BaseButton variant="primary" :to="requestVisit">Demander une visite</BaseButton>
    </div>

    <PhotoDialog :open="photosOpen" :images="images" :title="property.title" @close="photosOpen = false" />
  </div>
</template>

<style scoped>
.gallery{display:grid;grid-template-columns:2fr 1fr;grid-template-rows:1fr 1fr;gap:var(--space-1);position:relative;margin-top:var(--space-4);border-radius:var(--radius-card);overflow:hidden;height:min(56vw,460px)}
.gallery--single{grid-template-columns:1fr;grid-template-rows:1fr}
.gallery__hero{grid-row:1/3}
.gallery--single .gallery__hero{grid-row:auto}
.gallery :deep(.photo){height:100%}
.gallery__more{position:absolute;right:var(--space-3);bottom:var(--space-3)}
.listing{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:var(--space-6);padding-block:var(--space-5)}
.listing h1{font-size:var(--text-2xl)}
.facts{display:grid;grid-template-columns:repeat(4,1fr);gap:var(--space-2);margin-block:var(--space-4)}
.fact{padding:var(--space-3);display:grid;gap:2px}
.fact b{font-size:var(--text-lg)}
.section-title{margin-top:var(--space-5);margin-bottom:var(--space-2)}
.trustblock{padding:var(--space-4);margin-top:var(--space-5)}
.trustblock ul{margin:var(--space-2) 0 0;padding:0;list-style:none;display:grid;gap:var(--space-2);color:var(--color-muted)}
.booking{padding:var(--space-4);display:grid;gap:var(--space-2);position:sticky;top:var(--space-4)}
.booking p{margin:0}
.tile__price{font-size:var(--text-lg);font-weight:600;font-variant-numeric:tabular-nums}
.agentcard{padding:var(--space-4);display:flex;gap:var(--space-3);align-items:center;margin-top:var(--space-3)}
.avatar{width:48px;height:48px;flex:none;border-radius:50%;overflow:hidden;background:#EFE9E0;border:1px solid var(--color-hairline);display:grid;place-items:center;font-weight:600}
.mobilebar{display:none;position:sticky;bottom:0;align-items:center;justify-content:space-between;gap:var(--space-3);padding:var(--space-3) var(--space-4) calc(var(--space-3) + env(safe-area-inset-bottom,0px));background:var(--color-surface);border-top:1px solid var(--color-hairline);box-shadow:var(--shadow-overlay)}
@media (max-width:1023.98px){
  .listing{grid-template-columns:1fr}
  .booking{position:static}
}
@media (max-width:767.98px){
  .gallery{grid-template-columns:1fr;grid-template-rows:1fr;height:220px}
  .gallery > :not(.gallery__hero):not(.gallery__more){display:none}
  .facts{grid-template-columns:repeat(2,1fr)}
  .booking__cta{display:none}
  .mobilebar{display:flex}
}
</style>
```

- [ ] **Step 5: `app/error.vue`**

```vue
<script setup lang="ts">
import type { NuxtError } from '#app'

/** French, calm, and always one link away from somewhere useful. */
const props = defineProps<{ error: NuxtError }>()
const notFound = computed(() => props.error.statusCode === 404)

useSeoMeta({ title: () => notFound.value ? 'Page introuvable · DrymHome' : 'Erreur · DrymHome' })
</script>

<template>
  <div>
    <TopNav variant="home" />
    <main class="wrap error">
      <p class="eyebrow">Erreur {{ error.statusCode }}</p>
      <h1>{{ notFound ? 'Cette page est introuvable' : 'Une erreur est survenue' }}</h1>
      <p class="lede">{{ notFound ? 'L’annonce a peut-être été retirée, ou le lien est incomplet.' : 'Réessayez dans un instant.' }}</p>
      <BaseButton variant="primary" @click="clearError({ redirect: '/' })">Retour à l’accueil</BaseButton>
    </main>
  </div>
</template>

<style scoped>
.error{display:grid;gap:var(--space-3);justify-items:start;padding-block:var(--space-8)}
.error h1{font-size:var(--text-3xl)}
</style>
```

- [ ] **Step 6: Build and run the browser tests — PASS.** Prove the 404 test: make `[id].get.ts` throw a 500 for unknown ids and watch it fail on the status; restore.

- [ ] **Step 7: Commit**

```bash
git add app test/browser/listing.spec.ts
git commit -m "feat(listing): listing page, photo viewer and a French error page

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 15: Security headers and an enforced CSP (drim-home-fo#6)

**Files:**
- Modify: `nuxt.config.ts`
- Test: `test/browser/security.spec.ts`

**Interfaces:**
- Consumes: `mapStyleUrl` (Task 11).
- Produces: every HTML response carries the headers below; the CSP is enforced.

- [ ] **Step 1: Write the failing browser test** — `test/browser/security.spec.ts`:

```ts
import { expect, test } from '@playwright/test'
import { EMPTY_SEARCH, firstRentListing, searchPath } from './support'

const PAGES = ['/', '/recherche?type=rent', searchPath(EMPTY_SEARCH), `/annonce/${firstRentListing.id}`]

test('every page sends the security headers', async ({ request }) => {
  for (const path of PAGES) {
    const headers = (await request.get(path)).headers()
    expect(headers['x-content-type-options'], path).toBe('nosniff')
    expect(headers['referrer-policy'], path).toBe('strict-origin-when-cross-origin')
    expect(headers['x-frame-options'], path).toBe('DENY')
    expect(headers['strict-transport-security'], path).toContain('max-age=31536000')
    const csp = headers['content-security-policy']
    expect(csp, path).toContain("frame-ancestors 'none'")
    expect(csp, path).toMatch(/script-src 'self' 'strict-dynamic' 'nonce-[^']+'/)
    expect(csp, path).not.toMatch(/script-src[^;]*'unsafe-inline'/)
    expect(csp, path).toContain('https://tiles.openfreemap.org')
  }
})

test('no page triggers a CSP violation, the map included', async ({ page }) => {
  const violations: string[] = []
  page.on('console', (message) => {
    if (/Content Security Policy|Refused to/i.test(message.text())) {
      violations.push(message.text())
    }
  })
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.route('**/styles/positron', route => route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'paper', type: 'background', paint: { 'background-color': '#F2EDE5' } }] } }))
  for (const path of PAGES) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
  }
  expect(violations).toEqual([])
})
```

- [ ] **Step 2: Build and run — FAIL** (no headers).

- [ ] **Step 3: Configure `nuxt-security`** — add `'nuxt-security'` to `modules` in `nuxt.config.ts` and, below `mapStyleUrl`, `const mapOrigin = new URL(mapStyleUrl).origin`. Then add:

```ts
  /*
   * drim-home-fo#6. Every value is explicit: the module's defaults would rate-
   * limit one browser loading a feed of images (150 requests / 5 min), upgrade
   * the browser tests' http:// requests to https://, and set a cross-origin
   * embedder policy the map does not need. The CSP is enforced, not
   * report-only: test/browser/security.spec.ts proves no page violates it.
   */
  security: {
    rateLimiter: false, // rate limiting belongs at the edge and in Laravel
    headers: {
      crossOriginEmbedderPolicy: 'unsafe-none',
      crossOriginOpenerPolicy: 'same-origin',
      crossOriginResourcePolicy: 'same-origin',
      referrerPolicy: 'strict-origin-when-cross-origin',
      xFrameOptions: 'DENY',
      strictTransportSecurity: { maxAge: 31536000, includeSubdomains: true },
      permissionsPolicy: { camera: [], microphone: [], geolocation: [], 'display-capture': [], fullscreen: [] },
      contentSecurityPolicy: {
        'default-src': ["'self'"],
        'base-uri': ["'none'"],
        'object-src': ["'none'"],
        'frame-ancestors': ["'none'"],
        'form-action': ["'self'"],
        'script-src': ["'self'", "'strict-dynamic'", "'nonce-{{nonce}}'"],
        'script-src-attr': ["'none'"],
        // Inline style attributes (aspect ratios, MapLibre's positioning) need this; script stays strict.
        'style-src': ["'self'", "'unsafe-inline'"],
        'img-src': ["'self'", 'data:', 'blob:', mapOrigin],
        'font-src': ["'self'"],
        'connect-src': ["'self'", mapOrigin],
        // MapLibre runs its tile parsing in a worker created from a blob URL.
        'worker-src': ["'self'", 'blob:'],
        'child-src': ["'self'", 'blob:'],
        'upgrade-insecure-requests': false,
      },
    },
  },
```

- [ ] **Step 4: Build and run the whole browser suite — PASS.** If a directive arrives merged with the module's defaults (e.g. `'unsafe-inline'` still in `script-src`), the `not.toMatch` assertion catches it — read the module's merge behaviour in `node_modules/nuxt-security/dist/module.mjs` rather than loosening the test. If the map logs a violation, add exactly the origin or scheme it names to the matching directive and note it in the report.

- [ ] **Step 5: Commit**

```bash
git add nuxt.config.ts test/browser/security.spec.ts package.json package-lock.json
git commit -m "feat(security): enforced CSP with nonces and explicit security headers (#6)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 16: Cross-cutting gates — breakpoints, copy, trust colour, screens for review

**Files:**
- Create: `test/browser/gates.spec.ts`, `test/unit/copy.test.ts`

**Interfaces:**
- Produces: `REVIEW_SCREENS=1 npm run test:browser -- gates` writes a screenshot of every page at every breakpoint into `review-screens/` (git-ignored) for the look review (spec success criterion 6).

- [ ] **Step 1: Write the gates** — `test/browser/gates.spec.ts`:

```ts
import { expect, test } from '@playwright/test'
import { EMPTY_SEARCH, firstRentListing, firstSaleListing, searchPath } from './support'

/** The six breakpoints Phase A was reviewed at (spec success criterion 2). */
const WIDTHS: Record<string, number> = { 'lt-sm': 375, sm: 640, md: 768, lg: 1024, xl: 1280, '2xl': 1536 }
const PAGES: Record<string, string> = {
  home: '/',
  rent: '/recherche?type=rent',
  sale: '/recherche?type=sale',
  empty: searchPath(EMPTY_SEARCH),
  listing: `/annonce/${firstRentListing.id}`,
  'listing-sale': `/annonce/${firstSaleListing.id}`,
}
const BANNED = ['escrow', 'wallet', 'séquestre', 'paiement sécurisé', 'secure payment', 'fonds protégés', 'protected funds',
  'porte-monnaie', 'acompte', 'versement', 'paiement en ligne', 'remboursement garanti', 'nous encaissons', 'caution en ligne']
const TRUST_RGB = 'rgb(15, 118, 110)'

test.beforeEach(async ({ page }) => {
  await page.route('**/styles/positron', route => route.fulfill({ json: { version: 8, sources: {}, layers: [] } }))
})

for (const [name, path] of Object.entries(PAGES)) {
  for (const [breakpoint, width] of Object.entries(WIDTHS)) {
    test(`${name} holds at ${breakpoint} (${width}px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(0)
      if (process.env.REVIEW_SCREENS === '1') {
        await page.screenshot({ path: `review-screens/${name}-${breakpoint}.png`, fullPage: true })
      }
    })
  }

  test(`${name}: French copy, no money-custody language, trust colour reserved`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto(path)
    const text = await page.locator('body').innerText()
    for (const term of BANNED) {
      expect(text.toLowerCase(), term).not.toContain(term)
    }
    expect(text.match(/[A-Za-zÀ-ÿ]'[A-Za-zÀ-ÿ]/g) ?? [], 'ASCII apostrophes').toEqual([])
    if (name === 'sale' || name === 'listing-sale') {
      expect(text).not.toContain('/mois')
    }
    const misuse = await page.evaluate((trust) => [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((element) => {
        const style = getComputedStyle(element)
        return [style.color, style.backgroundColor, style.borderTopColor].includes(trust)
      })
      .filter(element => element.closest('.score, .badge-trust') === null)
      .map(element => element.outerHTML.slice(0, 120)), TRUST_RGB)
    expect(misuse).toEqual([])
  })
}
```

- [ ] **Step 2: Static copy check** — `test/unit/copy.test.ts`:

```ts
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/** The same tripwires as design/mockups/verify-copy.mjs, applied to the app's source. */
const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const BANNED = ['escrow', 'wallet', 'séquestre', 'paiement sécurisé', 'secure payment', 'fonds protégés', 'protected funds',
  'porte-monnaie', 'acompte', 'versement', 'paiement en ligne', 'remboursement garanti', 'nous encaissons', 'caution en ligne']

const sources = [
  ...(readdirSync(join(ROOT, 'app'), { recursive: true }) as string[]).filter(file => file.endsWith('.vue')).map(file => join('app', file)),
  'shared/utils/labels.ts',
]

/** Template text and string literals only — comments may be English and say "don't". */
function copyOf(file: string): string {
  const source = readFileSync(join(ROOT, file), 'utf8')
  const code = file.endsWith('.vue') ? (source.match(/<template>([\s\S]*)<\/template>/)?.[1] ?? '') : source
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '')
}

describe('copy rules in source', () => {
  it('uses no money-custody language', () => {
    for (const file of sources) {
      for (const term of BANNED) {
        expect(copyOf(file).toLowerCase(), `${file}: ${term}`).not.toContain(term)
      }
    }
  })

  it('uses typographic apostrophes in French copy', () => {
    for (const file of sources) {
      expect(copyOf(file).match(/[A-Za-zÀ-ÿ]'[A-Za-zÀ-ÿ]/g) ?? [], file).toEqual([])
    }
  })
})
```

- [ ] **Step 3: Run both** (`npm run test:unit`, `npm run build > /tmp/build.log 2>&1; npm run test:browser -- gates`). Fix what they find in the component or page CSS — never by loosening a gate. Prove the overflow gate: give `.filters` a `min-width: 900px`, watch every `lt-sm` case fail; restore. Prove the trust gate: give `.meta` the trust colour, watch it fail; restore.

- [ ] **Step 4: Produce the review screens**

```bash
REVIEW_SCREENS=1 npm run test:browser -- gates
ls review-screens | wc -l
```
Expected: 36 PNGs (6 pages × 6 breakpoints).

- [ ] **Step 5: Commit**

```bash
git add test/browser/gates.spec.ts test/unit/copy.test.ts
git commit -m "test(gates): six breakpoints, copy rules and the trust-colour reservation on every page

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 17: Documentation and final verification

**Files:**
- Modify: `CLAUDE.md` (rewrite, drim-home-fo#2), `README.md`, `docs/superpowers/specs/2026-10-05-client-app-phase-b-design.md` (drim-home-fo#8)

- [ ] **Step 1: Rewrite `CLAUDE.md`.** Replace the whole file. It must contain, concisely:
  - **Who you are** — a senior frontend engineer on Nuxt 4 / Vue 3 / Tailwind v4, French-first, accessibility and slow-connection performance as defaults.
  - **The product** — DrymHome connects home searchers with identity-verified agents in Douala; rent and sale are peers. **Pure SaaS: the platform never handles transactional money** — visit fees are paid directly to the agent; the banned-copy list (Global Constraints) and why.
  - **The design system** — tokens live in `app/assets/css/main.css` and are a verbatim copy of `design/mockups/hifi-review.html` (held by `test/unit/tokens.test.ts`); warm shell, terracotta for the one primary action, **teal reserved for trust**, structure by hairlines with one overlay shadow, Montserrat + Fraunces self-hosted, 44 px targets, viewport media queries for pages. No logo work is in scope.
  - **Architecture** — pages fetch only `/api/*` server routes; Phase B routes read `fixtures/` through `server/utils/fixtures.ts`; at integration only route bodies change. `shared/utils/search-query.ts` is the single search model (URL, route query, fixture key) and must keep no value imports. `formatPrice()` is the only place a price unit is decided.
  - **Commands** — `dev`, `build`, `typecheck`, `test:unit`, `test:nuxt`, `test:api`, `test:browser` (build first), `fixtures:capture` / `fixtures:check` (backend reset first), `verify:mockups`; `REVIEW_SCREENS=1` for review screenshots. Run builds from Bash, not PowerShell.
  - **Rules** — PrimeVue **4.5.5 only**, pinned exactly — never 5.x, which is commercially licensed and is npm's `latest` — used unstyled, imported where used, with behaviour from PrimeVue and every pixel from our tokens through pass-through; no new dependency without approval; French copy with `’`; every identified issue becomes a GitHub issue immediately; prove each test by breaking the code it protects.
  - **References** — the two specs, this plan, the mockup and its gates.

- [ ] **Step 2: README.** Add a "Running the app" section: prerequisites (Node 24; the backend checked out at `D:\laragon\www\drim-home` only for fixture capture), `npm install`, `npm run dev`, the test commands, and "Regenerating fixtures": reset the backend (`php artisan migrate:fresh --seed && php artisan demo:seed`), then `npm run fixtures:capture`; `npm run fixtures:check` must report no difference.

- [ ] **Step 3: Correct the spec (drim-home-fo#8).** In "Query pass on the public feed path", change "`per_page` is capped at 100" to "`per_page` is capped at 50 (`SearchListingRequest`)". Under "Stage 3 → Components", add one line: "Implementation deviations are recorded in drim-home-fo#9 (PrimeVue 4.5.5 unstyled `Dialog`, also used for the photo viewer; a native select for the neighbourhood field; the +N strip cell; no Surface chip yet)."

- [ ] **Step 4: Full verification, in order, from Bash**

```bash
npm run typecheck
npm run test:unit && npm run test:nuxt && npm run test:api
npm run build > /tmp/build.log 2>&1; echo "build exit=$?"
npm run test:browser
npm run verify:mockups
npm run fixtures:check
```
Expected: every command green; `build exit=0`; `Fixtures match a fresh capture`. Then the running-page proof the stack skill requires:

```bash
(PORT=3124 node .output/server/index.mjs &) ; sleep 3
curl -s http://localhost:3124/recherche?type=rent | grep -c 'class="tile'
curl -sI http://localhost:3124/ | grep -i 'content-security-policy' | head -c 120; echo
grep -c 'fonts.googleapis\|fonts.gstatic' .output/public/_nuxt/*.css
```
Expected: a positive tile count, a CSP header, zero Google font references. Stop the server afterwards.

- [ ] **Step 5: Commit**

```bash
git add CLAUDE.md README.md docs/superpowers/specs/2026-10-05-client-app-phase-b-design.md
git commit -m "docs: rewrite CLAUDE.md for the approved product, document the app and correct the spec

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 6: Hand over for the look review.** The branch is ready for the finishing step. The PR body (when the user chooses a PR) closes, **one keyword per line**: `Closes #2`, `Closes #4`, `Closes #6`, `Closes #8`. drim-home-fo#9 is already closed (deviations signed off 2026-10-10); drim-home-fo#3 stays open for the launch map decision. Spec success criterion 6 — the user approves the look on the running application — is the final gate: start `npm run dev`, share `review-screens/`, and record the verdict.
