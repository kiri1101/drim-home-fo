# Phase C2 (accounts) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Renters and agents can sign up, confirm their email, sign in and out, recover a password and manage their account, in French end to end. The token never reaches the browser.

**Architecture:** Four PRs, in order.
1. **Mockups** (`drim-home-fo`, branch `design/c2-accounts-mockups`). The account screens are added to the hi-fi review page, published, and **approved by the user before Part 4 starts**.
2. **Backend "account hardening"** (`drim-home`, branch `feat/c2-account-hardening`): case-insensitive email addresses (#225), account limits per device (#224), French messages, emails and paths (#223).
3. **Backend "neighbourhoods"** (`drim-home`, branch `feat/c2-neighbourhoods`): the full Douala neighbourhood list, which the user reviews (#167); alternative spellings; agent areas stored as references, plus proposals.
4. **Client** (`drim-home-fo`, branch `feat/c2-accounts`):
   - the token is sealed in an `HttpOnly` session cookie on the Nuxt server, and `laravel()` adds it in one place;
   - a CSRF middleware guards every state-changing `/api` request;
   - the seven pages, the signed-in top bar and the confirmation banner;
   - browser tests that follow real email links from Laravel's log.

Part 2 doesn't wait for the mockups. Part 3 waits for the user's review of the list. Part 4 merges after both backend PRs.

**Tech Stack:**
- **Backend:** Laravel 13, PHP 8.4, PostgreSQL, Redis (phpredis), Pest 4.
- **Client:** Nuxt 4.6.1 (Nitro 2.13, h3 1.15.11 with its built-in `useSession`), PrimeVue 4.5.5 unstyled, Tailwind v4, Vitest (projects `unit`, `nuxt`, `e2e`), Playwright.

**Spec:** `drim-home-fo/docs/superpowers/specs/2026-10-19-client-app-phase-c2-accounts-design.md` (approved 2026-10-19, amended in the same commit as this plan). Read it with this plan; section numbers below refer to it.

## Global Constraints

**Code and style**
- **Backend:** `declare(strict_types=1)`, PSR-12, explicit return types. Run `vendor/bin/pint --dirty --format agent` before every backend commit.
- **Client:** run every npm, test and build command from **Bash** (Git Bash), never PowerShell (drim-home-fo `CLAUDE.md`). Build UI on PrimeVue 4.5.5 components (unstyled, styled through `pt` and tokens), with PrimeIcons first. The mobile menu stays the Drawer opened by `pi-bars`.
- **French copy** uses the typographic apostrophe `’` (U+2019), never ASCII `'`. Edit it with the Edit or Write tool, never a shell one-liner, which drops the character on Windows.

**Dependencies**
- No new Composer or npm dependency. Sessions use h3's `useSession`; no CSRF-token package.
- PrimeVue stays at exactly 4.5.5 and PrimeIcons at 7.0.0. Never run `npm audit fix --force`.

**Configured values**

| Setting | Value |
|---|---|
| Session cookie | `__Host-drym_session`, with `HttpOnly; Secure; SameSite=Lax; Path=/`, no `Domain` |
| Session lifetime | `2592000` seconds (30 days), matching `SANCTUM_TOKEN_TTL_MINUTES=43200` |
| `NUXT_SESSION_PASSWORD` | server-only, at least 32 characters, required in production |
| `NUXT_SITE_ORIGIN` | server-only, the site's own origin (default `http://localhost:3000`), required in production |
| `ACCOUNT_RATE_LIMIT_PER_IP_PER_MINUTE` | 100: the shared per-IP ceiling for `login`, `register` and `password-reset` |
| Login budgets | 5/min per email + visitor; 20/min per visitor |
| Register budget | 5/min per visitor |
| Password-reset budgets | 3/min per email (unchanged); 10/min per visitor |
| `APP_LOCALE` | `fr` (`.env.example` and `phpunit.xml`) |

"Visitor" means `AppServiceProvider::visitorKey()` from C1: the user, else the trusted `X-Device-Id`, else the IP.

**Paths and parameters**

| Page | Path | Laravel redirects or links to it |
|---|---|---|
| Sign in | `/connexion?retour=…` | |
| Sign up | `/inscription?retour=…&parrain=CODE` | |
| Forgot password | `/mot-de-passe-oublie` | |
| New password | `/nouveau-mot-de-passe?token=…&email=…` | `ResetPasswordNotification` |
| Email confirmed | `/email-confirme?status=success\|already-verified\|invalid` | `EmailVerificationController` |
| Email changed | `/email-modifie?status=success\|cancelled\|invalid\|unavailable` | `EmailChangeController` |
| Account | `/compte` | |

**Invariants**
- **The token never reaches the browser.** No response body, header or HTML the browser receives contains it.
- **Session writes happen only in requests the browser sends** to `/api/auth/*`. Server rendering only reads the session, and account pages load their Laravel data in the browser (`server: false`).
- **No state change on `GET`.** Refreshing the session's snapshot from Laravel, or clearing a session Laravel no longer accepts, isn't one: both only mirror Laravel's own state.
- **Seeders never overwrite an admin-editable column** (the #105 rule), and pinned uuids stay pinned. Any index migration uses `CONCURRENTLY`.
- **Never loosen a gate.** Delete or rewrite a test only where a task names it.

**Process**
- **Test discrimination:** prove each new test by breaking the production line it protects, watching it fail, then restoring the line. Each task names that mutation.
- **Issues:** every issue found while executing gets a GitHub issue immediately.
- **Merging** is the user's call. Open the PRs; never merge them.
- **Closing keywords:** one keyword per issue, and never a closing keyword in front of an issue that must stay open. **drim-home-fo#24 stays open** (for `/tarifs`), so write "Left open, tracked in drim-home-fo#24".
- **Commits:** commit after every task. Each backend PR updates `plan/changelog/devLog.md` and `plan/changelog/prodLog.md`.
- **Attribution:** commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; PR bodies end with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.

## Review Focus

Five inputs the spec implies but no task's tests would otherwise meet. Each is pinned by a test in the task named.

1. **A hostile `retour`:** `//evil.example`, `/\evil.example`, `https://evil.example`, `/%2F%2Fevil.example`, `javascript:alert(1)`, ` /compte` with a leading space, and `/compte#x` (which is fine). Everything except a plain same-site path must fall back to `/`. Task C5: `safeReturnPath` table.
2. **A session cookie that isn't ours,** whether tampered, garbage, or sealed with an old password. It must read as signed out: no 500, and no stale name in the top bar. Task C2: `reads a tampered session cookie as signed out`.
3. **A double click on "Créer mon compte".** It must send one request, not two, so the second never comes back "adresse déjà utilisée" after a success. Task C6: `sends one request however often the button is pressed`.
4. **A neighbourhood typed without accents or in another case,** such as `ndogbong`, `NDOGBONG` or `Ndogbóng`, or an alternative spelling (`ndobong`). The picker must offer Ndogbong. Task C6: `neighbourhoodMatches` table.
5. **Laravel down or slow during sign-in.** The form keeps what was typed and says the service is unavailable (the 503/504 from C1), never "mot de passe incorrect". Task C6: `keeps the form and says the service is down when Laravel is unreachable`.

## Decisions made while planning (the spec is amended in the same commit as this plan)

- **Five account emails, not four.** `PasswordChangedNotification` is an account email too. `LoginFromNewDeviceNotification` sends no email (database and push only), so it's out of scope.
- **#225 joins Part 2.** Addresses are matched exactly as typed on PostgreSQL, so a phone's automatic capital would lock a user out, and one inbox could hold two accounts.
- **#226 filed.** The admin API can't add a neighbourhood, so proposals wait for a data change (the spec's last open question).
- **The spec's open question about internal calls is avoided, not answered.** Session writes happen only in requests the browser sends, and `/compte` loads its data in the browser. A `Set-Cookie` written inside an internal `useRequestFetch()` call never matters.
- **The snapshot comes from the sign-in and sign-up responses.** `AuthService` loads `roles` and `profile.country` on both, so no extra `auth/me` call is needed. A signed-in visitor's snapshot is refreshed **once per full page load**, in the background (`account-refresh.client.ts`). That's a single call, only for signed-in users, and never blocking rendering. It catches tokens revoked elsewhere.
- **How CI follows email links:** `MAIL_MAILER=log` (already in CI) and `QUEUE_CONNECTION=sync` (the account emails are queued). The browser tests read the last message for an address from Laravel's log file. Locally, the same two settings go in the backend `.env` for a browser run, documented next to C1's raised limits. The developer's `.env` currently uses Mailtrap and a database queue.
- **`APP_LOCALE=fr` breaks no existing test.** One test name mentions English text and none asserts it. `phpunit.xml` pins `APP_LOCALE=fr`, so the suite tests the shipped locale (the env-pin rule).
- **The demo seed writes no agent areas today** and needn't start. Spec §4's "the demo seed writes references too" is struck.
- **ODbL attribution** is a line under the neighbourhood picker: "Liste des quartiers © contributeurs OpenStreetMap". The map credits its tiles itself.

## File map

**Part 1, mockups (`drim-home-fo`, `design/c2-accounts-mockups`)**

| File | Change | Responsibility |
|---|---|---|
| `design/mockups/hifi-review.html` | modify | ten C2 screen templates and their nav buttons |
| `design/mockups/verify-copy.mjs` | modify | the new screen ids and French phrases |
| `design/mockups/README.md` | modify | the published version and its source commit |

**Part 2, backend (`drim-home`, `feat/c2-account-hardening`)**

| File | Change | Responsibility |
|---|---|---|
| `app/Models/User.php` | modify | `email` and `pending_email` set trimmed and lowercased |
| `app/Http/Requests/Concerns/NormalizesEmail.php` | create | `prepareForValidation()` trims and lowercases `email` |
| `app/Http/Requests/Auth/{Login,Register,RegisterAgent,ForgotPassword,ResetPassword,ChangeEmail}Request.php` | modify | use `NormalizesEmail` |
| `database/migrations/*_lowercase_user_emails.php` | create | case-duplicate probe, then lowercase |
| `config/throttle.php`, `app/Providers/AppServiceProvider.php` | modify | `account_per_ip_per_minute`, device-aware `login`, `register`, `password-reset` |
| `lang/fr.json`, `lang/fr/{auth,passwords,validation,notifications}.php` | create | French messages and email copy |
| `app/Notifications/{VerifyEmail,ResetPassword,PasswordChanged,ConfirmEmailChange,EmailChangeRequested}Notification.php` | modify | copy through `__()`, French paths |
| `app/Http/Controllers/Api/V1/Auth/{EmailVerification,EmailChange}Controller.php` | modify | French redirect paths |
| `.env.example`, `phpunit.xml` | modify | `APP_LOCALE=fr`, the ceiling variable |
| `tests/Feature/Auth/EmailCaseTest.php`, `tests/Feature/Security/AccountRateLimitTest.php`, `tests/Feature/Localization/FrenchMessagesTest.php`, `tests/Feature/Notifications/AccountEmailsTest.php` | create | |
| `tests/Feature/Security/LoginHardeningTest.php`, `tests/Feature/Auth/{EmailVerification,EmailChange,PasswordReset}Test.php` | modify | named tests only |

**Part 3, backend (`drim-home`, `feat/c2-neighbourhoods`)**

| File | Change | Responsibility |
|---|---|---|
| `database/seeders/data/douala-neighbourhoods.csv` | create | the reviewed list: `name,lat,lng,aliases,osm_id` |
| `database/migrations/*_add_aliases_to_locations_table.php` | create | `aliases` jsonb, nullable, no index |
| `app/Models/Location.php` | modify | `aliases` cast to array |
| `database/seeders/LocationSeeder.php` | modify | reads the CSV; aliases filled only when null |
| `app/Http/Controllers/Api/V1/Listing/LocationController.php` | modify | tree nodes carry `aliases` |
| `database/migrations/*_add_zone_proposals_to_profiles_table.php` | create | `zone_proposals` jsonb, nullable |
| `database/migrations/*_convert_zone_coverage_to_references.php` | create | names → uuids, the rest → proposals |
| `app/Models/Profile.php` | modify | `zone_proposals` cast; `zoneNames()` |
| `app/Rules/NeighbourhoodReference.php` | create | a live neighbourhood uuid |
| `app/Http/Requests/Auth/RegisterAgentRequest.php`, `app/Http/Requests/Profile/UpdateProfileRequest.php` | modify | references + proposals, at least one in total |
| `app/Http/Controllers/Api/V1/Auth/AuthController.php` | modify | pass `zone_proposals` |
| `app/Http/Resources/V1/{PublicUser,Profile,IdentityVerification}Resource.php` | modify | names out; references and proposals for the owner and admins |
| `tests/Feature/Location/NeighbourhoodSeedTest.php`, `tests/Feature/Profile/ZoneCoverageTest.php` | create | |
| `tests/Feature/Auth/AgentRegistrationTest.php`, `tests/Feature/Profile/{Profile,PublicAgentProfile}Test.php` | modify | named tests only |

**Part 4, client (`drim-home-fo`, `feat/c2-accounts`)**

| File | Change | Responsibility |
|---|---|---|
| `shared/types/account.ts` | create | `AccountSnapshot`, `UserPayload`, `SessionEntry`, `AccountDetails` |
| `shared/utils/account.ts` | create | `snapshotFrom()` |
| `shared/utils/return-path.ts` | create | `safeReturnPath()` |
| `shared/types/api.ts` | modify | `LocationNode.aliases?` |
| `server/utils/session.ts` | create | the sealed session and its helpers |
| `server/utils/laravel.ts` | modify | `LaravelRequest`: method, body, `account` |
| `server/utils/csrf.ts`, `server/middleware/csrf.ts` | create | `csrfVerdict()` and the middleware |
| `server/utils/device-name.ts` | create | `deviceNameFrom()` |
| `server/plugins/required-config.ts` | create | refuses to start in production without the session secret and the site origin |
| `server/middleware/private-pages.ts` | create | `Cache-Control: private, no-store` when a session cookie is present |
| `server/api/auth/*.ts` | create | the account routes (Tasks C4, C5) |
| `server/api/**` (the six C1 routes) | modify | the new `laravel()` signature |
| `nuxt.config.ts` | modify | `sessionPassword`, `siteOrigin`; `routeRules` for `/nouveau-mot-de-passe` |
| `app/composables/useAccount.ts`, `app/plugins/account.server.ts`, `app/plugins/account-refresh.client.ts`, `app/middleware/signed-in.ts` | create | account state |
| `app/utils/account-errors.ts`, `app/utils/neighbourhood-match.ts` | create | error mapping; the picker's matching |
| `app/components/{AuthCard,AccountMenu,EmailConfirmationBanner,NeighbourhoodPicker,GateMessage}.vue` | create | |
| `app/components/{TopNav,NavMenu}.vue` | modify | signed-in state |
| `app/pages/{connexion,inscription,mot-de-passe-oublie,nouveau-mot-de-passe,email-confirme,email-modifie,compte}.vue` | create | |
| `test/unit/{return-path,csrf,device-name,account-snapshot,neighbourhood-match,account-errors}.test.ts` | create | |
| `test/nuxt/{account-nav,sign-in-form,sign-up-form,neighbourhood-picker,account-page}.test.ts` | create | |
| `test/e2e/account.test.ts` | create | the session and routes on the live Laravel |
| `test/browser/{mail.ts,accounts.spec.ts}` | create | email links from the log; the journeys |
| `test/browser/{layout,security}.spec.ts` | modify | the new pages in their page lists |
| `playwright.config.ts`, `.github/workflows/app.yml`, `README.md`, `CLAUDE.md` | modify | env, CI, local setup |

---

# Part 1: mockups (`drim-home-fo`)

### Task M1: The sign-in and sign-up screens

**Files:**
- Modify: `design/mockups/hifi-review.html` (new `<template>`s after `screen-listing`, and buttons in `.rv-screens`)
- Modify: `design/mockups/verify-copy.mjs`

**Interfaces:**
- Produces: the templates `screen-connexion`, `screen-inscription`, `screen-inscription-agent`, `screen-mdp-oublie` and `screen-nouveau-mdp`, each with a `data-screen` button.

**What each screen shows** (spec §2 and the wireframe `design/wireframes/public/auth.html`):
- **Layout:** at `lg` and above, a brand panel beside the card; below `lg`, the card centred with its own logo. There's space above the form for C3's social buttons, but no buttons in it.
- **`screen-connexion`:** fields "Adresse e-mail" and "Mot de passe", the link "Mot de passe oublié ?", the primary button "Se connecter", and "Pas encore de compte ? Créer un compte".
- **`screen-inscription`:**
  - the segmented toggle "Je cherche un logement" / "Je suis agent", with renter selected;
  - fields Prénom, Nom, Adresse e-mail, Téléphone (facultatif), Pays (pre-filled "Cameroun"), Mot de passe and Confirmer le mot de passe;
  - the terms line "En continuant, vous acceptez les Conditions et la Politique de confidentialité", and the primary button "Créer mon compte".
- **`screen-inscription-agent`:** the same form with agent selected, plus:
  - "Nom de votre agence", with the hint "Le nom sous lequel vous exercez, même seul";
  - "Vos quartiers": a multi-select showing two chosen chips, the typed suggestion list open on "ndo" showing "Ndogbong" and "Ndokotti", and the link "Mon quartier n’est pas dans la liste";
  - the line "Liste des quartiers © contributeurs OpenStreetMap".
- **`screen-mdp-oublie`:** "Adresse e-mail", "Envoyer le lien", and below it the uniform confirmation "Si un compte existe pour cette adresse, un lien vous a été envoyé."
- **`screen-nouveau-mdp`:** "Nouveau mot de passe" twice and "Enregistrer".

- [ ] **Step 1: Extend the copy gate first.** In `verify-copy.mjs`:
  - add the five ids to `REQUIRED_IDS`;
  - add to `REQUIRED_FR`: `'Mot de passe oublié'`, `'Je suis agent'`, `'Mon quartier n’est pas dans la liste'`, `'le nom sous lequel vous exercez, même seul'` (compared case-insensitively, see Step 2) and `'Si un compte existe pour cette adresse'`.
- [ ] **Step 2: Make the French spot-check case-insensitive.** Change only the `REQUIRED_FR` check to `html.toLowerCase().includes(phrase.toLowerCase())`, so a sentence-initial capital doesn't fail it.
- [ ] **Step 3: Run the gate and watch it fail.**
  Run: `npm run verify:copy`
  Expected: FAIL, naming the five missing templates and the five phrases.
- [ ] **Step 4: Draw the five templates** with the existing classes (`btn--primary`, `card`, `segmented`, `chip`). New classes go in the page's `<style>`.
- [ ] **Step 5: Run all three gates.**
  Run: `npm run verify:mockups`
  Expected: `Copy tripwires clear.`, and the contrast and artifact gates pass.
- [ ] **Step 6: Prove the gate in both directions** (README rule). Replace `’` in "n’est" with `'` and expect `FAIL ASCII apostrophe`. Delete `screen-mdp-oublie` and expect `FAIL missing screen template`. Restore both.
- [ ] **Step 7: Check every new screen at the six widths** (`<sm`, `sm`, `md`, `lg`, `xl`, `2xl`) in the review page. No horizontal scroll; the brand panel shows only at `lg` and above.
- [ ] **Step 8: Commit.** `design(mockups): C2 sign-in and sign-up screens`

### Task M2: The account screens and states

**Files:** the same three as M1.

**Interfaces:**
- Produces: the templates `screen-email-confirme`, `screen-email-modifie`, `screen-compte`, `screen-compte-agent` and `screen-etats`.

**What each screen shows:**
- **`screen-email-confirme`:** the success state "Adresse confirmée" with "Continuer"; below it, the `invalid` state "Ce lien n’est plus valide" with "Recevoir un nouveau lien".
- **`screen-email-modifie`:** "Votre adresse a été modifiée" and "Le changement d’adresse a été annulé".
- **`screen-compte`:** the renter, still unconfirmed:
  - the top bar signed in, showing the first name "Aïcha" with a pi-chevron-down menu ("Mon compte", "Se déconnecter");
  - the banner "Confirmez votre adresse e-mail", with the address, "Renvoyer" and "Ce n’est pas la bonne adresse ?";
  - the sections Profil (Prénom, Nom, Téléphone, greyed out with the gate message "Confirmez votre adresse e-mail pour modifier votre profil"), Adresse e-mail, and Sessions (three rows, the current one marked "Cet appareil"), with "Se déconnecter partout".
- **`screen-compte-agent`:** the confirmed agent, with the status card "En attente de vérification": "Vous pouvez préparer vos annonces. Elles seront publiées après la vérification de votre identité." It also shows the agent's neighbourhoods as chips, including one proposal marked "proposé".
- **`screen-etats`:** a grid of form states:
  - a field error under "Adresse e-mail" ("Cette adresse est déjà utilisée.");
  - a 429: "Trop de tentatives. Réessayez dans 45 secondes.";
  - an outage: "Le service est momentanément indisponible. Réessayez dans un instant.";
  - the referral notice: "Le code de parrainage n’a pas été reconnu : votre compte a été créé sans.";
  - the country question removed: no "Vous êtes bien au Cameroun ?" anywhere.
- **Signed-out mobile menu:** the existing NavMenu; **signed-in**, the same Drawer with "Mon compte" and "Se déconnecter" in place of "Se connecter" and "Créer un compte". Drawn inside `screen-compte` at `<lg`.

- [ ] **Step 1: Extend the gate:** the five ids, plus the phrases `'Confirmez votre adresse e-mail'`, `'Se déconnecter partout'`, `'En attente de vérification'` and `'Réessayez dans'`.
- [ ] **Step 2: Run the gate and watch it fail.**
  Run: `npm run verify:copy`
  Expected: FAIL on the five ids and four phrases.
- [ ] **Step 3: Draw the five templates.**
- [ ] **Step 4: Run all three gates.**
  Run: `npm run verify:mockups`
  Expected: all three pass.
- [ ] **Step 5: Prove a markup check:** delete the banner's markup and expect `FAIL missing required French copy: "Confirmez votre adresse e-mail"`. Restore it.
- [ ] **Step 6: Check the six widths** as in M1.
- [ ] **Step 7: Commit.** `design(mockups): C2 account screens and states`

### Task M3: Publish, and the user's approval (gate)

- [ ] **Step 1:** Run `npm run build:artifact` and `npm run verify:mockups`. Expected: all pass.
- [ ] **Step 2:** Publish `design/mockups/dist/hifi-review.artifact.html` to **the existing URL** `https://claude.ai/artifact/VQmiocCSEAH1SUMy3oGrmC` (pass it as `url`).
- [ ] **Step 3:** Add the new version row to the README's table, with the source commit. Commit: `docs(mockups): record the C2 publish`.
- [ ] **Step 4:** Push, and open PR "Phase C2 mockups: the account screens".
- [ ] **Step 5: Stop until the user approves the screens.** Apply each correction as its own commit, republish, and record the version again. **Part 4 starts only after approval.**

---

# Part 2: backend PR "account hardening" (`drim-home`)

### Task B0: Branch

- [ ] **Step 1:** `git switch -c feat/c2-account-hardening origin/main` in `D:\laragon\www\drim-home`. The suite is green first: `php artisan test --compact`.

### Task B1: Email addresses match whatever their case (#225)

**Files:**
- Create: `app/Http/Requests/Concerns/NormalizesEmail.php`
- Modify: `app/Models/User.php`
- Modify: `app/Http/Requests/Auth/{LoginRequest,RegisterRequest,RegisterAgentRequest,ForgotPasswordRequest,ResetPasswordRequest,ChangeEmailRequest}.php`
- Create: `database/migrations/2026_10_20_000001_lowercase_user_emails.php`
- Test: `tests/Feature/Auth/EmailCaseTest.php`

**Interfaces:**
- Produces: `trait NormalizesEmail { protected function prepareForValidation(): void }`, which trims and lowercases `email` when it's a string. Also `User` attribute mutators for `email` and `pending_email`, using `Attribute::make(set: fn (?string $v) => $v === null ? null : Str::lower(trim($v)))`.

- [ ] **Step 1: Write the failing test.**

```php
<?php

declare(strict_types=1);

use App\Models\User;
use App\Notifications\ResetPasswordNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

/*
 * #225: PostgreSQL compares text case-sensitively and phone keyboards capitalise
 * the first letter of a field. An address must match whatever its case.
 */

function registrationFor(string $email): array
{
    return ['first_name' => 'Aïcha', 'last_name' => 'Mbarga', 'email' => $email,
        'password' => 'Password123!', 'password_confirmation' => 'Password123!'];
}

it('stores the address trimmed and lowercased, and signs in whatever its case', function (): void {
    $this->postJson('/api/v1/auth/register', registrationFor(' Aicha.Mbarga@Mail.com '))->assertCreated();

    expect(User::query()->value('email'))->toBe('aicha.mbarga@mail.com');

    $this->postJson('/api/v1/auth/login', ['email' => 'AICHA.mbarga@MAIL.com', 'password' => 'Password123!'])->assertOk();
});

it('refuses a second account for the same inbox in another case', function (): void {
    $this->postJson('/api/v1/auth/register', registrationFor('aicha@mail.com'))->assertCreated();

    $this->postJson('/api/v1/auth/register', registrationFor('Aicha@Mail.com'))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['email']);
});

it('sends the reset link whatever the case of the address', function (): void {
    Notification::fake();
    $user = User::factory()->create(['email' => 'aicha@mail.com']);

    $this->postJson('/api/v1/auth/password/forgot', ['email' => 'Aicha@Mail.com'])->assertOk();

    Notification::assertSentTo($user, ResetPasswordNotification::class);
});

it('lowercases the address an email change asks for', function (): void {
    $user = User::factory()->create(['password' => 'Password123!']);

    $this->actingAs($user, 'sanctum')
        ->postJson('/api/v1/auth/email/change', ['email' => 'New.Address@Mail.com', 'password' => 'Password123!'])
        ->assertSuccessful();

    expect($user->fresh()->pending_email)->toBe('new.address@mail.com');
});

it('lowercases the addresses already stored', function (): void {
    DB::table('users')->insert(['uuid' => (string) Str::uuid(), 'first_name' => 'A', 'last_name' => 'B',
        'email' => 'Upper@Mail.com', 'created_at' => now(), 'updated_at' => now()]);

    (require database_path('migrations/2026_10_20_000001_lowercase_user_emails.php'))->up();

    expect(DB::table('users')->value('email'))->toBe('upper@mail.com');
});

it('changes nothing and says why when two stored addresses differ only by case', function (): void {
    foreach (['twin@mail.com', 'Twin@Mail.com'] as $email) {
        DB::table('users')->insert(['uuid' => (string) Str::uuid(), 'first_name' => 'A', 'last_name' => 'B',
            'email' => $email, 'created_at' => now(), 'updated_at' => now()]);
    }

    expect(fn () => (require database_path('migrations/2026_10_20_000001_lowercase_user_emails.php'))->up())
        ->toThrow(RuntimeException::class, 'twin@mail.com');

    expect(DB::table('users')->pluck('email')->sort()->values()->all())->toBe(['Twin@Mail.com', 'twin@mail.com']);
});
```

Before running, check the `users` columns that are `NOT NULL` without a default (`database-schema`), and add them to the two raw inserts if needed.

- [ ] **Step 2: Run the test and watch it fail.**
  Run: `php artisan test --compact --filter=EmailCaseTest`
  Expected: FAIL. The first test stores `Aicha.Mbarga@Mail.com`; the migration file doesn't exist.
- [ ] **Step 3: Implement.**
  - **The trait,** used in the six requests.
  - **The two mutators on `User`.**
  - **The migration** (no index, so no `CONCURRENTLY`):
    1. `up()` first selects `lower(email)` groups with `count(*) > 1`. If any exist, it throws `RuntimeException` listing them, as "Addresses differing only by case: …; merge or rename them first", and changes nothing.
    2. Otherwise it runs `UPDATE users SET email = lower(trim(email))`, and the same for `pending_email` where it isn't null.
    3. `down()` is a no-op, commented: lowercasing can't be undone, and nothing needs undoing.
- [ ] **Step 4: Run the test and watch it pass.**
  Run: `php artisan test --compact --filter=EmailCaseTest`
  Expected: 6 passed.
- [ ] **Step 5: Mutation.** Remove `NormalizesEmail` from `LoginRequest`: the first test fails. Remove the probe: the last test fails. Restore both.
- [ ] **Step 6:** `php artisan test --compact` is all green; run `vendor/bin/pint --dirty --format agent`.
- [ ] **Step 7: Commit.** `fix(auth): email addresses match whatever their case (#225)`

### Task B2: Account limits per device, under a per-IP ceiling (#224)

**Files:**
- Modify: `config/throttle.php` (adds `'account_per_ip_per_minute' => (int) env('ACCOUNT_RATE_LIMIT_PER_IP_PER_MINUTE', 100)`)
- Modify: `app/Providers/AppServiceProvider.php` (`login`, `register`, `password-reset`, and a private `accountLimits()`)
- Modify: `.env.example`, `phpunit.xml` (pin `ACCOUNT_RATE_LIMIT_PER_IP_PER_MINUTE=100`)
- Test: `tests/Feature/Security/AccountRateLimitTest.php`
- Modify: `tests/Feature/Security/LoginHardeningTest.php`. The test `caps registrations per IP` is **rewritten** as `caps registrations per device`, because spec §4 changes exactly that behaviour.

**Interfaces:**
- Consumes: `visitorKey(Request): string` (C1).
- Produces: `private function accountCeiling(Request $request): Limit`, which is `Limit::perMinute(config('throttle.account_per_ip_per_minute'))->by('account-ceiling:'.$request->ip())`. The limiters:
  - `login` = [5 by `lower(email).'|'.visitorKey`, 20 by `visitorKey`, the ceiling];
  - `register` = [5 by `visitorKey`, the ceiling];
  - `password-reset` = [3 by `lower(email).'|password-reset'` (unchanged), 10 by `visitorKey`, the ceiling].

- [ ] **Step 1: Write the failing test.** Use the `publicReadAs` pattern from `VisitorRateLimitTest`, with `trustedproxy.proxies = 127.0.0.1` and `throttle.account_per_ip_per_minute = 8` in `beforeEach`:
  - `gives two devices behind one address separate sign-up budgets`: five registrations from device A are created, the sixth from A is 429, and the next from device B is created.
  - `still caps sign-ups across devices at the per-IP ceiling`: eight registrations from eight new devices are created, and the ninth is 429.
  - `keeps the per-email reset budget across devices`: three forgot requests for one email, from three devices, are 200; the fourth, from a fourth device, is 429.
  - `limits sign-in attempts per email and device`: five wrong-password logins for one email from device A, then the sixth from A is 429. The same email from device B gets a 422, not a 429.
- [ ] **Step 2: Run it and watch it fail.**
  Run: `php artisan test --compact --filter=AccountRateLimitTest`
  Expected: FAIL. Device B is refused, because the budget is per IP.
- [ ] **Step 3: Implement the limiters and config.**
- [ ] **Step 4:** Rewrite `caps registrations per IP` as `caps registrations per device`: five from one device are created, and the sixth from the same device is 429.
- [ ] **Step 5: Run the account and login tests.**
  Run: `php artisan test --compact --filter="AccountRateLimitTest|LoginHardeningTest"`
  Expected: all pass.
- [ ] **Step 6: Mutation.** Key `register` by IP again: the first test fails. Drop the ceiling: the second fails. Restore both.
- [ ] **Step 7:** Full suite, pint, then commit: `fix(security): account limits per device, under a per-IP ceiling (#224)`

### Task B3: Laravel answers in French

**Files:**
- Create: `lang/fr/auth.php`, `lang/fr/passwords.php` and `lang/fr/validation.php`. Translate **every key** of the framework's English files (`vendor/laravel/framework/src/Illuminate/Translation/lang/en/*.php`); don't publish `lang/en`.
- Create: `lang/fr.json`, with the framework's mail template strings in French: `"Hello!"`, `"Regards,"`, `"Whoops!"`, `"All rights reserved."`, and `"If you're having trouble clicking the \":actionText\" button, copy and paste the URL below\ninto your web browser:"`.
- Modify: `.env.example` and `phpunit.xml` (`APP_LOCALE=fr`)
- Test: `tests/Feature/Localization/FrenchMessagesTest.php`

**Exact strings the tests pin:**

| Key | French |
|---|---|
| `auth.failed` | `Ces identifiants ne correspondent à aucun compte.` |
| `auth.throttle` | `Trop de tentatives. Réessayez dans :seconds secondes.` |
| `passwords.sent` | `Si un compte existe pour cette adresse, un lien vous a été envoyé.` |
| `validation.unique` | `Cette :attribute est déjà utilisée.` |
| `validation.attributes` | `email` → `adresse e-mail`, `password` → `mot de passe`, `first_name` → `prénom`, `last_name` → `nom`, `phone` → `téléphone`, `agency_name` → `nom de l’agence`, `zone_coverage` → `quartiers`, `country_iso_code` → `pays` |

- [ ] **Step 1: Write the failing test.**

```php
it('says a failed sign-in in French', function (): void {
    $this->postJson('/api/v1/auth/login', ['email' => 'nobody@mail.com', 'password' => 'Wrong12345!'])
        ->assertUnprocessable()
        ->assertJsonPath('errors.email.0', 'Ces identifiants ne correspondent à aucun compte.');
});

it('says a taken address in French, with a French field name', function (): void {
    User::factory()->create(['email' => 'taken@mail.com']);

    $this->postJson('/api/v1/auth/register', registrationFor('taken@mail.com'))
        ->assertJsonPath('errors.email.0', 'Cette adresse e-mail est déjà utilisée.');
});
```

  `registrationFor()` comes from B1. Move it into `tests/Pest.php` here, so both files share it.
- [ ] **Step 2: Run it and watch it fail.**
  Run: `php artisan test --compact --filter=FrenchMessagesTest`
  Expected: FAIL, the messages are English.
- [ ] **Step 3: Write the files.**
- [ ] **Step 4: Run it, then the full suite.**
  Expected: all green. The decision above says no existing test asserts English text. If one does, it's a finding: add it to this task's commit message and fix that test's expectation.
- [ ] **Step 5: Mutation.** Set `APP_LOCALE=en` in `phpunit.xml`: both tests fail. Restore it.
- [ ] **Step 6: Commit.** `feat(i18n): Laravel answers in French`

### Task B4: The five account emails in French, linking to French paths (#223)

**Files:**
- Create: `lang/fr/notifications.php`, with keys per email: `verify_email.{subject,greeting,intro,action,expiry,outro}`, and the same for `reset_password`, `password_changed`, `confirm_email_change` and `email_change_requested`.
- Modify: the five notification classes (every literal becomes `__('notifications.<email>.<key>', [...])`)
- Modify: `ResetPasswordNotification::resetUrl()`, to `$base.'/nouveau-mot-de-passe?'.http_build_query(...)`
- Modify: `EmailVerificationController::backToFrontend()`, to `"{$base}/email-confirme?status={$status}"`
- Modify: `EmailChangeController::backToFrontend()`, to `"{$base}/email-modifie?status={$status}"`
- Test: `tests/Feature/Notifications/AccountEmailsTest.php`
- Modify: `EmailVerificationTest` and `EmailChangeTest`. Each existing `assertRedirectContains('status=…')` gains a path assertion; no test is removed.

**Exact subjects and actions:**

| Email | Subject | Action |
|---|---|---|
| Verify | `Confirmez votre adresse e-mail DrymHome` | `Confirmer mon adresse` |
| Reset | `Réinitialisez votre mot de passe DrymHome` | `Choisir un nouveau mot de passe` |
| Password changed | `Votre mot de passe DrymHome a été modifié` | (none) |
| Confirm change | `Confirmez votre nouvelle adresse e-mail DrymHome` | `Confirmer cette adresse` |
| Change requested | `Changement d’adresse demandé sur votre compte DrymHome` | `Ce n’était pas moi : annuler` |

- [ ] **Step 1: Write the failing test.** Use a dataset over the five notifications, built for a factory user. Each case renders `toMail($user)` and asserts:
  - `->subject` equals the table's subject;
  - `->actionText` equals the action, where there is one;
  - `->actionUrl` path: verify and the two change links point at the API's signed routes, as now; reset starts with `config('app.frontend_url').'/nouveau-mot-de-passe?token='`;
  - the rendered `(string) $mail->render()` contains `Cordialement` and contains **none** of `Hello`, `Regards`, `If you`, `Confirm`, `Reset`. This check is case-sensitive: the change link's path contains `confirm` in lowercase.

  Then add to the two controller tests:
  - `assertRedirect(config('app.frontend_url').'/email-confirme?status=success')` (and the same for `invalid` and `already-verified`);
  - `…/email-modifie?status=success|cancelled|invalid|unavailable`.
- [ ] **Step 2: Run it and watch it fail.**
  Run: `php artisan test --compact --filter="AccountEmailsTest|EmailVerificationTest|EmailChangeTest"`
  Expected: FAIL, with English subjects and `/auth/…` paths.
- [ ] **Step 3: Implement** the translation file, the five classes and the three paths.
- [ ] **Step 4: Run the same command and watch it pass.**
- [ ] **Step 5: Mutation.** Put back `/auth/reset-password`: the reset case fails. Put back `/auth/email-verified`: the redirect assertions fail. Restore both.
- [ ] **Step 6:** Full suite, pint, then commit: `feat(i18n): the account emails in French, linking to French paths (#223)`

### Task B5: Changelogs, a follow-up issue, then the first backend PR

- [ ] **Step 1: File the follow-up** for the client paths #223 leaves to later phases (`/listings`, `/subscriptions`, web push), so #223 can close.
- [ ] **Step 2: devLog entry** `[2026-10-2x] Phase C2, account hardening`, covering what, why and tests, as the C1 entries do.
- [ ] **Step 3: prodLog entry**, with a pre-deployment checklist:
  - `APP_LOCALE=fr`;
  - `ACCOUNT_RATE_LIMIT_PER_IP_PER_MINUTE` (default 100, tune from traffic);
  - **the email migration aborts if two stored addresses differ only by case.** Run its probe query against production first, and merge or rename any pair it lists.
- [ ] **Step 4: Commit,** push, and open the PR. The body has one keyword per line: `Closes #223`, `Closes #224`, `Closes #225`.

---

# Part 3: backend PR "neighbourhoods" (`drim-home`)

### Task N1: The Douala neighbourhood list, reviewed by the user (gate)

**Files:**
- Create: `database/seeders/data/douala-neighbourhoods.csv` (UTF-8, header `name,lat,lng,aliases,osm_id`; `aliases` separated by `|`, `osm_id` empty for user additions)

- [ ] **Step 1: Fetch the candidates.** Run Overpass through **Python's** TLS (`python -I`, `urllib`), from a new folder in the scratchpad: curl's schannel fails its handshake on the dev machine. Query a bounding box, not an area (lighter on the server):
  `node["place"~"^(suburb|neighbourhood|quarter)$"](3.95,9.60,4.15,9.85);out tags;`
  Keep `name`, `alt_name`, `old_name`, `lat` and `lon`. If Overpass answers 502 three times, ask the user to export the same query as GeoJSON from overpass-turbo.eu in their browser, and save it in the scratchpad.
- [ ] **Step 2: Build the draft CSV.**
  - Add the 13 names already seeded, keeping their coordinates.
  - Merge duplicates, with differences of case and accents treated as one name.
  - Add `Ndogbong` with the alias `Ndobong`, and `Bonamoussadi`, if OSM lacks them, flagged "added".
- [ ] **Step 3: Make a review sheet:** an alphabetical table with name, aliases, coordinates, a link to `https://www.openstreetmap.org/?mlat=…&mlon=…#map=16/…`, and a flag for added or unsure rows. Publish it as a private artifact, carrying the ODbL credit.
- [ ] **Step 4: Stop until the user has reviewed it.** Apply their corrections (names, spellings, missing places, wrong positions), then commit the CSV: `data(locations): Douala neighbourhoods, reviewed by the user`.

### Task N2: Alternative spellings, and the seeder reading the list

**Files:**
- Create: `database/migrations/2026_10_21_000001_add_aliases_to_locations_table.php` (nullable `jsonb` `aliases`, no index)
- Modify: `app/Models/Location.php` (`'aliases' => 'array'`)
- Modify: `database/seeders/LocationSeeder.php`
- Modify: `app/Http/Controllers/Api/V1/Listing/LocationController.php` (`buildTree()` adds `'aliases' => $location->aliases ?? []` to each node)
- Test: `tests/Feature/Location/NeighbourhoodSeedTest.php`

**Interfaces:**
- Produces: tree nodes carry `aliases: list<string>`. Pinned uuids stay `ReferenceUuid::for('locations', "Cameroon/Douala/{name}")`, so the existing 13 keep theirs.

- [ ] **Step 1: Write the failing test.**
  - `seeds every neighbourhood in the reviewed list`: the count of Douala neighbourhoods equals the CSV's data rows.
  - `keeps the pinned uuid of a neighbourhood that was already seeded`: Akwa's uuid equals `ReferenceUuid::for('locations', 'Cameroon/Douala/Akwa')`.
  - `is safe to run twice`: running the seeder again leaves the count unchanged.
  - `never overwrites an alternative spelling an admin set`: set Akwa's aliases to `['Akwa Nord']`, reseed, and they're still `['Akwa Nord']`.
  - `sends alternative spellings in the location tree`: `/api/v1/locations/tree` has `aliases` on Ndogbong containing `Ndobong`.
- [ ] **Step 2: Run it and watch it fail.**
  Run: `php artisan test --compact --filter=NeighbourhoodSeedTest`
  Expected: FAIL, 13 rows and no `aliases`.
- [ ] **Step 3: Implement.** The seeder reads the CSV with `SplFileObject` and calls `withTrashed()->firstOrCreate()` with the aliases in the *create* attributes. An existing row with null aliases gets them; a non-null value is never written.
- [ ] **Step 4: Run it and watch it pass,** then the full suite. `CatalogueCacheTest` must stay green: the tree is cached, and location writes bump it.
- [ ] **Step 5: Mutation.** Write aliases unconditionally: the admin test fails. Drop `aliases` from `buildTree()`: the last test fails.
- [ ] **Step 6:** Pint, then commit: `feat(locations): the reviewed Douala list, with alternative spellings (#167)`

### Task N3: Agent areas stored as references, with proposals

**Files:**
- Create: `database/migrations/2026_10_21_000002_add_zone_proposals_to_profiles_table.php` (nullable `jsonb` `zone_proposals`)
- Create: `database/migrations/2026_10_21_000003_convert_zone_coverage_to_references.php`
- Create: `app/Rules/NeighbourhoodReference.php`
- Modify: `app/Models/Profile.php`, `RegisterAgentRequest`, `UpdateProfileRequest`, `AuthController::registerAgent()`, and the three resources
- Test: `tests/Feature/Profile/ZoneCoverageTest.php`
- Modify, named tests only:
  - `AgentRegistrationTest`: the test sending `['Bonanjo', 'Akwa']` now sends their uuids and expects them stored;
  - `ProfileTest`: the zone update test sends uuids;
  - `PublicAgentProfileTest`: stores uuids and still asserts the names `['Makepe', 'Bonamoussadi']` in `data.profile.zone_coverage`.

**Interfaces:**
- **`NeighbourhoodReference`** (`ValidationRule`): passes when the value is the uuid of a non-deleted `locations` row of type `neighborhood`.
- **`Profile::zoneNames(): list<string>`:** the names of `zone_coverage`, in stored order, in one query.
- **Request rules:**
  - `zone_coverage` is `['array']` with `.*` `['uuid', new NeighbourhoodReference]`;
  - `zone_proposals` is `['array', 'max:5']` with `.*` `['string', 'max:100']`;
  - an `after()` hook requires `count(zone_coverage) + count(zone_proposals) >= 1` at agent sign-up, with error key `zone_coverage`.
- **Payloads:**
  - public (`PublicUserResource`): `zone_coverage` is `zoneNames()`, so the shape is unchanged;
  - owner: `UserResource` (served by `auth/me`, the only account endpoint an unconfirmed user can reach) adds top-level `zones` (a list of `{id, name}`) and `zone_proposals` (strings), both null for non-agents. `ProfileResource` returns `zone_coverage` as `zoneNames()`, plus the same two fields;
  - admin (`IdentityVerificationResource`): names and `zone_proposals`.
- **The conversion migration aborts** with a clear message when some profile has a non-empty `zone_coverage` and the list holds 13 neighbourhoods or fewer, meaning the full list isn't seeded yet. On an empty or fresh database it does nothing.

- [ ] **Step 1: Write the failing test.**
  - `stores the neighbourhoods an agent picks as references`
  - `refuses a uuid that is not a live neighbourhood` (a city's uuid, a deleted neighbourhood's, a random one)
  - `accepts an agent whose only area is a proposal`
  - `refuses an agent with no area at all`
  - `shows names to the public and references with proposals to the owner`
  - `converts stored names to references and keeps the rest as proposals`: seed the locations, insert raw `['Akwa', 'ndobong', 'Quartier Inconnu']`, run the conversion's `up()`, and expect Akwa's and Ndogbong's uuids, plus `zone_proposals = ['Quartier Inconnu']`. Names match case- and accent-insensitively against name and aliases, via `Str::ascii(Str::lower(…))`.
  - `refuses to convert before the full list is seeded`: 13 neighbourhoods and one profile with names gives a `RuntimeException`, and the row is unchanged.
  - `sends an agent's areas and proposals with the account`: `auth/me` for an agent has `zones` and `zone_proposals`; for a renter both are null.
- [ ] **Step 2: Run it and watch it fail.**
  Run: `php artisan test --compact --filter=ZoneCoverageTest`
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run it and the three modified files,** then the full suite.
- [ ] **Step 5: Mutation.** Drop the `type` check from the rule: the city case passes when it shouldn't. Drop the `after()` hook: the no-area test fails.
- [ ] **Step 6:** Pint, then commit: `feat(profiles): agent areas as neighbourhood references, with proposals`

### Task N4: Changelogs, then the second backend PR

- [ ] **Step 1: devLog and prodLog entries.** The prodLog's deploy order: run `db:seed --class=LocationSeeder` before the conversion migration (the migration refuses otherwise, Task N3). In practice, run `migrate` for the two schema migrations, seed, then `migrate` again.
- [ ] **Step 2: Commit, push, and open the PR,** with `Closes #167` on its own line. #226 stays open (it's admin work).

---

# Part 4: client PR (`drim-home-fo`)

Starts after Task M3's approval. Develop against a local backend checked out on a branch that has Parts 2 and 3 merged in (or paired same-named branches).

**Execute Task C2 (the session) before Task C1 (`laravel()`):** C1 uses C2's `accountToken()` and `endAccountSession()`. Review Focus 2's test lives in C2.

### Task C0: Branch, and a backend ready for account tests

- [ ] **Step 1:** `git switch -c feat/c2-accounts origin/main` in `drim-home-fo`.
- [ ] **Step 2:** In the backend `.env` for local runs: `APP_LOCALE=fr`, `MAIL_MAILER=log` and `QUEUE_CONNECTION=sync`, the C1 raised limits, plus `ACCOUNT_RATE_LIMIT_PER_IP_PER_MINUTE=100000`. Run `php artisan config:clear`, `migrate` and `db:seed --class=LocationSeeder`.
- [ ] **Step 3:** In the client `.env`: `NUXT_SESSION_PASSWORD` (48 random characters) and `NUXT_SITE_ORIGIN=http://localhost:3000`.

### Task C1: `laravel()` for actions, with the token added in one place

**Files:**
- Modify: `server/utils/laravel.ts`
- Modify: the six routes under `server/api/` (mechanical)
- Test: `test/unit/upstream.test.ts` (the log line carries the method); `test/e2e/api.test.ts` stays green unchanged

**Interfaces:**
- Consumes: `accountToken(event)` and `endAccountSession(event)` (Task C2; build C2's `session.ts` first if executing in order).
- Produces:

```ts
export interface LaravelRequest {
  query?: string
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: Record<string, unknown>
  /** Send the session's token; a 401 ends the session before the error is rethrown. */
  account?: boolean
}
export async function laravel<T>(event: H3Event, path: string, request?: LaravelRequest): Promise<T>
```

- The six routes change from `laravel(event, path, query)` to `laravel(event, path, { query })`.
- With `account: true` and no session, the function throws a 401 `createError` without calling Laravel.
- The log line uses `request.method ?? 'GET'`. The `Authorization` header is never logged (C1 logs no headers).

- [ ] **Step 1: Write the failing unit test:** `logs the method of an action`, asserting `upstreamLogLine('POST', '/auth/login', …)` starts with `POST /auth/login`.
- [ ] **Step 2: Run it and watch it fail.**
  Run: `npm run test:unit -- upstream`
- [ ] **Step 3: Implement,** and update the six callers.
- [ ] **Step 4:** Run `npm run test:unit` and `npm run typecheck`, then `npm run build` and `npm run test:api`. Expected: all green.
- [ ] **Step 5: Commit.** `refactor(server): laravel() carries a method, a body and the session's token`

### Task C2: The sealed session

**Files:**
- Create: `shared/types/account.ts`, `shared/utils/account.ts`, `server/utils/session.ts`, `server/plugins/required-config.ts`
- Modify: `nuxt.config.ts` (`runtimeConfig.sessionPassword: ''` and `runtimeConfig.siteOrigin: 'http://localhost:3000'`, both server-only)
- Test: `test/unit/account-snapshot.test.ts`, and `test/e2e/account.test.ts` (created here)

**Interfaces:**

```ts
// shared/types/account.ts
export type AccountRole = 'renter' | 'agent' | 'admin'
export type PublishingStatus = 'enabled' | 'awaiting_identity' | 'suspended'
export interface AccountSnapshot { firstName: string, role: AccountRole, emailConfirmed: boolean, publishing: PublishingStatus | null }
export interface UserPayload {   // Laravel's UserResource, the fields C2 reads
  id: string, first_name: string, last_name: string, email: string, phone: string | null,
  email_verified_at: string | null, pending_email: string | null, roles?: string[],
  publishing: { enabled: boolean, status: PublishingStatus } | null,
  profile?: { country?: { iso_code: string } | null },
  zones?: { id: string, name: string }[] | null,   // agents only (Task N3)
  zone_proposals?: string[] | null,
}
export interface SessionEntry { id: number, name: string, last_used_at: string | null, is_current: boolean }

// shared/utils/account.ts
export function snapshotFrom(user: UserPayload): AccountSnapshot   // roles: superadmin|admin → 'admin', agent → 'agent', else 'renter'

// server/utils/session.ts
export const ACCOUNT_SESSION_COOKIE = '__Host-drym_session'
export const ACCOUNT_SESSION_MAX_AGE = 2_592_000
export async function readAccount(event: H3Event): Promise<AccountSnapshot | null>
export async function accountToken(event: H3Event): Promise<string | null>
export async function startAccountSession(event: H3Event, token: string, user: UserPayload): Promise<AccountSnapshot>
export async function refreshAccount(event: H3Event, user: UserPayload): Promise<AccountSnapshot>
export async function endAccountSession(event: H3Event): Promise<void>
```

- **Every helper calls `useSession(event, config)`** with:
  - `name: ACCOUNT_SESSION_COOKIE`, `password: useRuntimeConfig(event).sessionPassword` and `maxAge: ACCOUNT_SESSION_MAX_AGE`;
  - `cookie: { httpOnly: true, secure: true, sameSite: 'lax', path: '/' }`.
- **A seal that fails to open reads as no session.** h3 returns empty data for one; the e2e test proves it.
- **`required-config.ts`:** when `process.env.NODE_ENV === 'production'`, it throws at startup if `sessionPassword.length < 32`, or if `siteOrigin` is empty or the default.
- **Test runs set both values,** because the browser and e2e tests run the production build: `playwright.config.ts` `webServer.env`, and `process.env` before `setup()` in `account.test.ts`.

- [ ] **Step 1: Write the failing tests.**
  - **Unit:** `snapshotFrom` for a renter, an agent awaiting identity, and an admin who also has the agent role (gives `admin`); and `emailConfirmed` is false when `email_verified_at` is null.
  - **e2e, in `test/e2e/account.test.ts`:** fix the port with `setup({ port: 3124 })` and set `NUXT_SITE_ORIGIN=http://127.0.0.1:3124`.
    - `reads a tampered session cookie as signed out`: `GET /` with `Cookie: __Host-drym_session=garbage` answers 200, and the HTML contains "Se connecter".
    - `refuses to start in production without a session secret`: spawn `node .output/server/index.mjs` with `NUXT_SESSION_PASSWORD=` and expect a non-zero exit within 10 s, with stderr naming `NUXT_SESSION_PASSWORD`.
- [ ] **Step 2: Run them and watch them fail.**
  Run: `npm run test:unit -- account-snapshot`, then `npm run build && npm run test:api -- account`
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and watch them pass.**
- [ ] **Step 5: Mutation.** Swallow the startup throw: the second e2e test fails. Map `superadmin` to `renter`: the unit test fails.
- [ ] **Step 6: Commit.** `feat(server): the account session, sealed in an HttpOnly cookie`

### Task C3: CSRF guard on state-changing requests

**Files:**
- Create: `server/utils/csrf.ts`, `server/middleware/csrf.ts`
- Test: `test/unit/csrf.test.ts`; two cases in `test/e2e/account.test.ts`

**Interfaces:**

```ts
export interface CsrfInput { method: string, path: string, origin?: string, secFetchSite?: string, contentType?: string, siteOrigin: string }
export type CsrfVerdict = 'allow' | 'cross-origin' | 'not-json'
export function csrfVerdict(input: CsrfInput): CsrfVerdict
```

**Rules,** in order:
1. `GET`, `HEAD`, `OPTIONS`, and any path not under `/api/`, are allowed.
2. With an `Origin` that isn't exactly `siteOrigin`, the verdict is `cross-origin`.
3. With no `Origin`, a `Sec-Fetch-Site` other than `same-origin` or `none` gives `cross-origin`.
4. A `POST`, `PUT` or `PATCH` whose `Content-Type` media type isn't `application/json` gives `not-json`; `DELETE` needs no body.
5. Otherwise `allow`.

The middleware answers 403 for `cross-origin` and 415 for `not-json`, with an empty body.

- [ ] **Step 1: Write the failing unit test** as a table:
  - allows a same-origin JSON POST;
  - refuses `Origin: https://evil.example`;
  - refuses `Origin: http://localhost:3000.evil.example` (a prefix isn't a match);
  - refuses no Origin with `Sec-Fetch-Site: cross-site`;
  - allows no Origin with `Sec-Fetch-Site: same-origin`;
  - refuses `application/x-www-form-urlencoded` and `text/plain` (the two a cross-site form can send);
  - accepts `application/json; charset=utf-8`;
  - allows `GET /api/listings` from anywhere;
  - allows a `DELETE` with no content type.
- [ ] **Step 2: Run it and watch it fail.**
  Run: `npm run test:unit -- csrf`
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** The two e2e cases, `refuses a cross-origin sign-in` (`POST /api/auth/login` with `Origin: https://evil.example` gives 403) and `refuses a form-encoded sign-in` (415), belong to Task C4, which creates the route. Add them to C4's Step 1.
- [ ] **Step 5: Mutation.** Compare origins with `startsWith`: the prefix case fails. Restore it.
- [ ] **Step 6: Commit.** `feat(server): refuse cross-site and non-JSON state changes`

### Task C4: Sign-up, sign-in and sign-out routes

**Files:**
- Create: `server/api/auth/login.post.ts`, `server/api/auth/register.post.ts`, `server/api/auth/logout.post.ts`, `server/api/auth/logout-everywhere.post.ts`, `server/api/auth/account.get.ts`, `server/utils/device-name.ts`
- Create: `server/middleware/private-pages.ts`
- Test: `test/unit/device-name.test.ts`; e2e in `test/e2e/account.test.ts`

**Interfaces** (the browser sees these; **no response carries a token**):

| Route | Body | Calls Laravel | Answers |
|---|---|---|---|
| `POST /api/auth/login` | `{ email, password }` | `POST /auth/login` with `device_name: deviceNameFrom(UA)` | `{ account: AccountSnapshot }`; starts the session |
| `POST /api/auth/register` | `{ role: 'renter' \| 'agent', first_name, last_name, email, phone?, country_iso_code, password, password_confirmation, referral_code?, agency_name?, zone_coverage?, zone_proposals? }` | `POST /auth/register` or `/auth/register/agent`, with `device_name` | `{ account, referralDropped: boolean }`; starts the session |
| `POST /api/auth/logout` | none | `POST /auth/logout` (`account: true`) | 204; ends the session, even when Laravel answers 401 |
| `POST /api/auth/logout-everywhere` | none | `POST /auth/logout-everywhere` (`account: true`) | 204; ends the session |
| `GET /api/auth/account` | | `GET /auth/me` (`account: true`) | `{ account: AccountSnapshot, user: UserPayload }`; refreshes the snapshot; 401 when signed out |

- **The register route forwards only the fields listed** (a whitelist, never the raw body).
- **Referral retry:** when Laravel answers 422 with `errors` whose only key is `referral_code`, the route retries once without it and returns `referralDropped: true`.
- **`deviceNameFrom(userAgent: string): string`** gives `"<Navigateur> · <Système>"`:
  - browsers: Chrome, Firefox, Safari, Edge, Opera, Samsung Internet;
  - systems: Android, iOS, Windows, macOS, Linux;
  - anything else is `Navigateur`.
- **`private-pages.ts`** sets `Cache-Control: private, no-store` on every response when the request carries `__Host-drym_session`, and always on `/api/auth/*`.

- [ ] **Step 1: Write the failing tests.**
  - **Unit:** `deviceNameFrom` over a table of five real user-agent strings (Chrome on Android, Safari on iPhone, Firefox on Windows, Samsung Internet, an empty string).
  - **e2e, against the live Laravel:**
    - `signs up a renter, sets an HttpOnly session and never sends the token`: the response JSON has no key named `token`, and no `/\d+\|[A-Za-z0-9]{40}/` (the Sanctum token shape) appears in the body. `Set-Cookie` has `__Host-drym_session=…; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`.
    - `signs in and the account route then knows who it is`.
    - `answers a wrong password with Laravel's French message` (422, `errors.email[0]` is `Ces identifiants ne correspondent à aucun compte.`).
    - `signs out and Laravel no longer accepts the token`: capture the token through the recording upstream proxy (`test/e2e/upstream-proxy.ts` sees the `Authorization` header). Sign out, then `GET {LARAVEL}/api/v1/auth/me` with that token gives 401.
    - `creates the account without an unknown referral code` (`referralDropped: true`, 201).
    - `ends the session when Laravel stops accepting the token`: revoke through Laravel directly (`logout-everywhere` with the captured token), then `GET /api/auth/account` gives 401, and its `Set-Cookie` clears `__Host-drym_session`.
    - `sends no-store with every account response`.
- [ ] **Step 2: Run them and watch them fail.**
  Run: `npm run test:unit -- device-name`, then `npm run build && npm run test:api -- account`
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and watch them pass,** with Task C3's two e2e cases now on the real route.
- [ ] **Step 5: Mutation.** Return Laravel's body as is from `login.post.ts`: the token test fails. Skip `endAccountSession` on 401: the last-but-one test fails.
- [ ] **Step 6: Commit.** `feat(server): sign-up, sign-in and sign-out, the token kept server-side`

### Task C5: Account maintenance routes, account state, and `retour`

**Files:**
- Create: `server/api/auth/password/forgot.post.ts`, `server/api/auth/password/reset.post.ts`, `server/api/auth/email/resend.post.ts`, `server/api/auth/email/change.post.ts`, `server/api/auth/sessions.get.ts`, `server/api/auth/sessions/[id].delete.ts`, `server/api/auth/profile.patch.ts`
- Create: `shared/utils/return-path.ts`, `app/composables/useAccount.ts`, `app/plugins/account.server.ts`, `app/plugins/account-refresh.client.ts`, `app/middleware/signed-in.ts`
- Test: `test/unit/return-path.test.ts`; e2e additions

**Interfaces:**
- The routes map one to one onto Laravel's (spec §2's table). Each passes a whitelist of fields, and every route with `account: true` refreshes the snapshot after a success that changes the account (email change, profile).
- **`safeReturnPath(value: unknown): string`** returns `value` only if it's a string that starts with `/`, whose second character is neither `/` nor `\`, which contains no control characters or whitespace, and which `new URL(value, 'https://drymhome.invalid')` keeps on the host `drymhome.invalid`. Otherwise it returns `'/'`.
- **`useAccount(): { account: Readonly<Ref<AccountSnapshot | null>>, refresh(): Promise<void>, signOut(): Promise<void> }`**, with its state in `useState('account')`.
- **`account.server.ts`** sets that state from `readAccount(useRequestEvent())`. **`account-refresh.client.ts`** calls `refresh()` once after the app mounts, only when the state isn't null.
- **`signed-in.ts`** sends a visitor with no account to `/connexion?retour=<the current path>`.

- [ ] **Step 1: Write the failing tests.**
  - **Unit:** the `safeReturnPath` table from Review Focus 1, plus `/annonce/abc?x=1` kept as is.
  - **e2e:** `answers "forgot password" the same for an unknown address`: identical status and body for a known and an unknown address. `changes the email and the snapshot follows`.
- [ ] **Step 2: Run them and watch them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and watch them pass.**
- [ ] **Step 5: Mutation.** Accept `//`: the table fails. Restore it.
- [ ] **Step 6: Commit.** `feat: account maintenance routes, account state and a safe return path`

### Task C6: The sign-in and sign-up pages

**Files:**
- Create: `app/components/AuthCard.vue` (the split layout from M1), `app/components/NeighbourhoodPicker.vue`, `app/utils/neighbourhood-match.ts`, `app/utils/account-errors.ts`
- Create: `app/pages/connexion.vue`, `app/pages/inscription.vue`
- Modify: `shared/types/api.ts` (`LocationNode` gains `aliases?: string[]`)
- Test: `test/unit/neighbourhood-match.test.ts`, `test/unit/account-errors.test.ts`, `test/nuxt/sign-in-form.test.ts`, `test/nuxt/sign-up-form.test.ts`, `test/nuxt/neighbourhood-picker.test.ts`

**Interfaces:**
- **`neighbourhoodMatches(node: LocationNode, typed: string): boolean`** compares the typed text against the name and aliases, case- and accent-insensitively. It folds with `normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()`, and matches at the start of any word.
- **`account-errors.ts`:**
  - `fieldErrors(error: unknown): Record<string, string>`: the first message per field from a 422's `data.errors`;
  - `formFailure(error: unknown): { kind: 'fields' | 'rate-limited' | 'unavailable' | 'gate' | 'unknown', message: string, retryAfter?: number }`. The French copy is exactly as in M2: 429 gives "Trop de tentatives. Réessayez dans N secondes."; 502, 503 and 504 give "Le service est momentanément indisponible. Réessayez dans un instant.";
  - `gateCopy(code: string): string` for `EMAIL_VERIFICATION_REQUIRED`, `ACCOUNT_SUSPENDED` and `AGENT_NOT_APPROVED`.
- **`NeighbourhoodPicker`:**
  - `v-model` is `{ zones: string[], proposals: string[] }`, and the prop is `neighbourhoods: LocationNode[]`;
  - PrimeVue `AutoComplete` in `multiple` mode, its suggestions filtered by `neighbourhoodMatches`;
  - the link "Mon quartier n’est pas dans la liste" opens an `InputText` that adds a proposal, at most 5;
  - the OSM credit line sits under it.
- **Email inputs** carry `type="email" autocomplete="email" autocapitalize="none" inputmode="email" spellcheck="false"`.
- **Country `Select`:** its options are the active countries' ISO codes (`CM`, `CF`, `TD`, `GQ`, `GA`, `CG`), labelled with `new Intl.DisplayNames(['fr'], { type: 'region' })`, with `CM` pre-selected.
- **Submit buttons** are disabled while a request is pending.

- [ ] **Step 1: Write the failing tests.**
  - **Unit:** the `neighbourhoodMatches` table from Review Focus 4 (`ndogbong`, `NDOGBONG`, `Ndogbóng` and `ndobong` all match Ndogbong; `bog` doesn't match the start of a word); and `formFailure` for a 422, a 429 with `Retry-After: 45`, a 503, and a 504.
  - **Component:**
    - `sends one request however often the button is pressed` (Review Focus 3): `registerEndpoint` mocked, three clicks, one call.
    - `shows Laravel's message under the field it belongs to`.
    - `keeps the form and says the service is down when Laravel is unreachable` (Review Focus 5).
    - `shows the agent fields only when "Je suis agent" is chosen`.
    - `asks for no neighbourhood from a renter`.
    - `goes back to a safe retour after signing in, and home for a hostile one`.
    - `tells the user the referral code was not recognised`.
- [ ] **Step 2: Run them and watch them fail.**
  Run: `npm run test:unit -- neighbourhood-match account-errors`, then `npm run test:nuxt -- sign-in-form sign-up-form neighbourhood-picker`
- [ ] **Step 3: Implement,** following the approved mockups at all six breakpoints.
- [ ] **Step 4: Run them and watch them pass.**
- [ ] **Step 5: Mutation.** Remove the pending guard: the double-click test fails. Drop the alias matching: `ndobong` fails.
- [ ] **Step 6: Commit.** `feat: the sign-in and sign-up pages`

### Task C7: The password and email landing pages

**Files:**
- Create: `app/pages/mot-de-passe-oublie.vue`, `app/pages/nouveau-mot-de-passe.vue`, `app/pages/email-confirme.vue`, `app/pages/email-modifie.vue`
- Modify: `nuxt.config.ts`: `routeRules: { '/nouveau-mot-de-passe': { security: { headers: { referrerPolicy: 'no-referrer' } } } }`
- Test: cases in `test/e2e/account.test.ts` and `test/nuxt/account-page.test.ts`

**Behaviour:**
- **`/email-confirme`:** each status has its own copy. `invalid` offers "Recevoir un nouveau lien" when signed in, and "Se connecter" otherwise. On `success` it calls `refresh()` when signed in, so the banner goes away.
- **`/nouveau-mot-de-passe`:** with no token or email, it shows "Ce lien n’est pas complet" and a link to `/mot-de-passe-oublie`. On success it goes to `/connexion?reinitialise=1`, which shows "Votre mot de passe a été modifié. Connectez-vous."

- [ ] **Step 1: Write the failing tests.**
  - **e2e:** `sends no referrer from the password reset page` (`GET /nouveau-mot-de-passe?token=x&email=y` has `referrer-policy: no-referrer`); `keeps the default referrer policy elsewhere` (`/connexion` has `strict-origin-when-cross-origin`).
  - **Component:** each status of both landing pages shows its copy, and an unknown status shows the `invalid` copy.
- [ ] **Step 2: Run them and watch them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and watch them pass.**
- [ ] **Step 5: Mutation.** Remove the route rule: the referrer test fails.
- [ ] **Step 6: Commit.** `feat: password and email landing pages`

### Task C8: `/compte`, the signed-in top bar and the banner

**Files:**
- Create: `app/pages/compte.vue` (`definePageMeta({ middleware: 'signed-in' })`; data through `useFetch(..., { server: false })`)
- Create: `app/components/AccountMenu.vue`, `app/components/EmailConfirmationBanner.vue`, `app/components/GateMessage.vue`
- Modify: `app/components/TopNav.vue` (`AccountMenu` when signed in, `BaseButton` "Se connecter" otherwise; the banner below the bar when `!emailConfirmed`)
- Modify: `app/components/NavMenu.vue` (the `ACCOUNT` list depends on `useAccount()`)
- Test: `test/nuxt/account-nav.test.ts`, `test/nuxt/account-page.test.ts`

**Behaviour** (spec §2, mockups M2):
- **Profile edits** are disabled, with `GateMessage`, until the email is confirmed.
- **The sessions list** marks `is_current` as "Cet appareil", and each other row has "Déconnecter" (`DELETE`).
- **"Se déconnecter partout"** asks for confirmation (PrimeVue `ConfirmDialog`), then signs out.
- **The agent status card** reads `publishing.status`.

- [ ] **Step 1: Write the failing component tests.**
  - `shows "Se connecter" to a visitor and the first name to a signed-in user`.
  - `offers "Mon compte" and "Se déconnecter" in the mobile menu when signed in`.
  - `shows the confirmation banner only until the email is confirmed`.
  - `explains why the profile can't be edited yet`.
  - `marks the current session and lets the others be closed`.
  - `tells an agent awaiting identity what comes next`.
- [ ] **Step 2: Run them and watch them fail.**
  Run: `npm run test:nuxt -- account-nav account-page`
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and watch them pass.**
- [ ] **Step 5: Mutation.** Show the banner regardless of `emailConfirmed`: the banner test fails.
- [ ] **Step 6: Commit.** `feat: the account page, the signed-in top bar and the confirmation banner`

### Task C9: Journeys in a real browser, following real email links

**Files:**
- Create: `test/browser/mail.ts`
- Create: `test/browser/accounts.spec.ts`
- Modify: `test/browser/layout.spec.ts` and `test/browser/security.spec.ts` (add the seven pages to their page lists)
- Modify: `playwright.config.ts` (`webServer.env` gains `NUXT_SESSION_PASSWORD` and `NUXT_SITE_ORIGIN: 'http://localhost:3123'`)

**Interfaces:**
- **`lastMailTo(address: string): Promise<{ subject: string, links: string[] }>`** reads the backend's log from `process.env.BACKEND_LOG ?? '../drim-home/storage/logs/laravel.log'`. It takes the last message whose `To:` is the address, and decodes quoted-printable (it removes `=\r?\n`, then decodes `=XX`). It returns the `href`s.
- **When the log has no message for the address within 10 s,** it fails with: "No email for <address> in <path>: run the backend with MAIL_MAILER=log and QUEUE_CONNECTION=sync (README, Running the browser tests)."

**Changed on 2026-12-25:** emails come from Mailpit, through `linkMailedTo(address, path)` and `openMailedLink(page, link)`. The log loses entries under parallel requests (drim-home#281). Every mention of `lastMailTo` and `BACKEND_LOG` in this plan is replaced by this.

- [ ] **Step 1: Write the journeys.**
  - `a renter signs up from a listing, confirms the email and lands back`: start on `/annonce/<id>`, then "Se connecter" → "Créer un compte". Fill the form, see the banner, and follow the confirmation link from `lastMailTo` (it goes through Laravel to `/email-confirme?status=success`). The banner is gone, and "Continuer" goes back to the listing.
  - `an agent picks a listed neighbourhood and proposes a missing one`: then `/compte` shows both, the proposal marked "proposé".
  - `a forgotten password is reset from the email`: the link goes to `/nouveau-mot-de-passe`, then `/connexion?reinitialise=1`, then sign in with the new password.
  - `an email change is confirmed from the new inbox`.
  - `signing out everywhere signs this browser out too`.
  - `a phone keyboard's capital doesn't matter`: sign up as `Aicha.X@…`, sign out, and sign in as `aicha.x@…`.
- [ ] **Step 2: Run them and watch them pass.**
  Run: `npm run build && npm run test:browser -- accounts layout security`
  Then the whole suite: `npm run test:browser`.
- [ ] **Step 3: Mutation.** Point `lastMailTo` at a missing file: the journeys fail with the README message. Restore it.
- [ ] **Step 4: Commit.** `test(browser): account journeys through real email links`

### Task C10: CI, local setup, and the client PR

**Files:**
- Modify: `.github/workflows/app.yml`:
  - the backend `.env` gets `set_env APP_LOCALE fr`, `set_env QUEUE_CONNECTION sync` and `set_env ACCOUNT_RATE_LIMIT_PER_IP_PER_MINUTE 100000`; `MAIL_MAILER log` becomes `smtp`, with `MAIL_HOST 127.0.0.1` and `MAIL_PORT 1025`, and the job gets a Mailpit service (ports 1025 and 8025);
  - seeding includes `LocationSeeder`;
  - the client job gets `NUXT_SESSION_PASSWORD: ${{ github.run_id }}-${{ github.run_attempt }}-c2-session-secret-padding`.
- Modify: `README.md`, the "Running the browser tests" section, with the backend `.env` switches from Task C0 and why.
- Modify: `CLAUDE.md`, with the traps learned:
  - the token never reaches the browser;
  - session writes only in requests the browser sends;
  - email links come from Mailpit.

- [ ] **Step 1:** Push the branch. With same-named backend branches pushed, CI pairs them (C1 rule). Expected: green.
- [ ] **Step 2:** Run a whole-branch review with a fresh reviewer, as in C1, and fix with RED→GREEN tests.
- [ ] **Step 3:** Open the PR "Phase C2: accounts". The body lists the issues this phase resolves (the backend issues close in their own PRs). It says "Left open, tracked in drim-home-fo#24 (/tarifs)". It lists the spec's open questions with how each was settled.

## Self-review (done while writing; kept for the executor)

- **Spec coverage:**
  - §1 mockups: M1 to M3.
  - §2 screens: C6 to C8.
  - §3: session C2, data path C1, 401 C4, signing out C4, `retour` C5, CSRF C3, no-store C4, errors C6.
  - §4: 1 is B3 and B4; 2 is B2; 3 is N1 and N2; 4 is N3.
  - §5 tests: across all tasks.
  - §6 order: Parts 1 to 4.
  - Success criteria: 1 by C9; 2 by C4; 3 by C3; 4 by C5; 5 by N3 and C9; 6 by B2; 7 by C9, layout and security.
- **Added beyond the spec, and why:**
  - #225 (B1): a lockout on phones;
  - the OSM credit line: ODbL;
  - `/connexion?reinitialise=1`: a confirmation after the reset;
  - the startup refusal (C2): a missing secret must never fall back.
- **Types checked across tasks:** `AccountSnapshot`, `UserPayload`, `LaravelRequest`, `safeReturnPath` and `neighbourhoodMatches` are named the same everywhere they appear.
