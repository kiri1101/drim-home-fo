# CLAUDE.md

Guidance for Claude Code in this repository: the DrymHome client app. Epic: drim-home-fo#1.

## Who you are

A senior frontend engineer on Nuxt 4, Vue 3 and Tailwind v4. The app is French-first, and accessibility and performance on slow connections are defaults, not extras. Be concise, give the why, and prove behaviour with tests.

## The product

DrymHome connects home searchers with identity-verified agents in Douala. Rent and sale are peers.

**Pure SaaS: the platform never handles transactional money.** Visit fees are paid directly to the agent. Copy that suggests custody would misstate what the platform is (a regulatory posture, not a style choice), so these terms are banned in every user-facing string: `escrow`, `wallet`, `séquestre`, `paiement sécurisé`, `secure payment`, `fonds protégés`, `protected funds`, `porte-monnaie`, `acompte`, `versement`, `paiement en ligne`, `remboursement garanti`, `nous encaissons`, `caution en ligne`. The app's tests (`test/unit/copy.test.ts`, `test/browser/gates.spec.ts`) read the list in `test/copy-rules.ts`; the design archive's `design/mockups/verify-copy.mjs` keeps its own copy. No logo work is in scope.

## The design system

- Tokens live in `app/assets/css/main.css`, a verbatim copy of `design/mockups/hifi-review.html` (held by `test/unit/tokens.test.ts`), so the approved look cannot drift.
- Warm shell; terracotta for the one primary action; **teal is reserved for trust** (`TrustScore`, `TrustBadge`) so it keeps its meaning; structure by hairlines, with one shadow for overlays only.
- Montserrat (UI) and Fraunces (display), self-hosted from `public/fonts/`: no webfont CDN at runtime.
- **Touch targets are at least 44 px below lg (1024 px), where the screen is most likely touch. From lg up the compact sizes stay, because a mouse is precise** (fo#44).
  - Controls take their height from `--tap-control` (35 px from lg up) and `--tap-chip` (25 px from lg up), set once in `main.css`, never from a fixed number.
  - The gates check 375 and 768 px; `targets.spec.ts` pins the switch on each side of 1024 px.
- Pages respond to the viewport with `@media (max-width: N.98px)` queries, not range syntax (iOS 16.4+ is too new for the launch market).

## Architecture

- Pages fetch only `/api/*` server routes, and those routes reach Laravel through `server/utils/laravel.ts`, the only way the Nuxt server talks to the backend. Every call forwards the visitor (`server/middleware/visitor.ts`); a server-rendered page must use `useRequestFetch()` or `useFetch()`, never a bare `$fetch`, or its calls lose the visitor.
- **A security fix in the server code must also be made in the admin app**, which has copies of the visitor, CSRF, session and Laravel files.
- `shared/utils/search-query.ts` is the single search model: URL, route query and Laravel query. A search therefore always means one thing.
- `formatPrice()` decides the unit of every **listing price**, so `/mois` can never attach to a sale price (other amounts, such as the `FCFA` in `index.vue` and `labels.ts`, are written where they stand). The words "par mois" elsewhere are chosen from the market type, in `shared/utils/labels.ts` and the filter sheet. That wording is guarded today by `test/unit/labels.test.ts`, because no captured sale screen shows it yet; the sale pages in `gates.spec.ts` must contain neither `/mois` nor `par mois`, so the gate will catch it once one does.

## Stack and pins

Held versions, each with its reason (read the lockfile, not this list, for anything else):

- **Nuxt 4.6.1** (lockfile), with Vite 8. The app is written for Nuxt 4: `test/unit/framework-pin.test.ts` fails if the range leaves the 4.x line. Moving to a new minor is a dependency change: it needs approval and the full suite, browser tests included.
- **Vue `^3.5.43` and Vue Router `^5.4.0`.** These are the minimums Nuxt 4.6 itself requires. A lower range lets npm install a second, nested copy of Vue, and two Vue instances break reactivity.
- **PrimeVue 4.5.5, exact pin.** 5.x is commercially licensed and is npm's `latest`. `test/unit/licences.test.ts` fails if any `primevue`, `primeicons`, `@primevue/*` or `@primeuix/*` package is not MIT.
- **PrimeIcons 7.0.0, exact pin.** 8.x is under the same commercial PrimeUI licence and requires a licence key; 7.0.0 is the last MIT release. The same test holds this pin.
- **TypeScript `~6.0.3`.** TypeScript 7.0.2 breaks `vue-tsc` 3.3.13 (drim-home-fo#10).
- Node 24 (what the plan was developed on; `package.json` declares no engine).

## Commands

Run builds and tests from **Bash**, not PowerShell: PowerShell 5.1 turns stderr warnings into a failed exit code.

- `npm run dev`, `npm run build`, `npm run typecheck`
- `npm run test:unit`, `npm run test:nuxt`, `npm run test:api`
- `npm run test:browser`: Playwright against the built server, so **build first**. `REVIEW_SCREENS=1` writes review screenshots to `review-screens/` and loads the real map style.
- `npm run verify:mockups`: the Phase A contrast, copy and artifact gates.

## Rules

- **Build on PrimeVue components; do not hand-make them.** For anything interactive, such as a select, toggle, dialog, drawer, menu, popover or tabs, use the PrimeVue 4.5.5 component, so its events, states, ARIA attributes, keyboard handling and focus management come wired. It is used **unstyled** and imported where it is used. Behaviour comes from PrimeVue; every pixel comes from our tokens, through `pt` classes and CSS, so the look stays ours. Never load a PrimeVue theme. Examples: `Input/InputSelect.vue` (`Select`), `SegmentedControl.vue` (`SelectButton`), `NavMenu.vue` (`Drawer` and `Button`).
- **Icons come from PrimeIcons** (`<i class="pi pi-…" aria-hidden="true">`). Use an inline SVG only when PrimeIcons has no suitable icon. An icon-only control carries an `aria-label`, because the icon itself is hidden from screen readers.
- No new dependency without approval.
- **Never run `npm audit fix --force`.** With `--force` npm may pick any version outside the vulnerable range, a lower major included: it once rewrote `nuxt` to `^3.7.4` and the dev server stopped starting (#40). Use plain `npm audit fix` on a branch, then run the full suite.
- French copy uses the typographic apostrophe `’`, never `'`. Code and docs are English.
- Verify every new page at the six breakpoints the gates use (375, 640, 768, 1024, 1280, 1536).
- The gates in `test/browser/gates.spec.ts` must stay green. **Never loosen a gate**: change the code instead.
- Prove each test by breaking the code it protects and watching it go red; a test whose fixture sits where correct and broken code agree proves nothing.
- Every identified issue becomes a GitHub issue under epic #1 immediately, never only a chat remark.
- In PR bodies put closing keywords one per line: `Closes #1, #2` closes only #1.
- Commit messages end with the `Co-Authored-By` trailer the session supplies.

## Traps this project has hit

- **MapLibre's worker.** MapLibre 6 finds its worker with a `new URL()` the bundler cannot see, so `MapPanel.vue` imports it with `?url` and calls `setWorkerUrl()`. A missing worker does not stop `load` or the pins, and every map starts one whatever the style, so the worker is guarded by the "served as JavaScript" and "starts and runs" tests in `test/browser/search.spec.ts`, and by the "worker runs" check under the enforced policy in `test/browser/security.spec.ts` (#26).
- **Browser tests never reach the real tile server.** Every spec imports `test` and `expect` from `test/browser/support.ts`, whose `page` fixture answers the style with a local stub, refuses every other request to the map origin (so no test can reach the real server), and fails a test that made such a request while it ran. It does not wait for the page to settle. A test needing another answer adds its own `page.route`. `test/browser/isolation.spec.ts` proves both halves, and `test/unit/browser-fixture.test.ts` fails if a spec imports a value from `@playwright/test` and so bypasses the fixture. The one exception is `REVIEW_SCREENS=1`, for the look review.
- **PrimeVue `Dialog` is used headless** (`FilterSheet`, `PhotoDialog`). It teleports to `<body>`, so tests query the page. It gives no initial focus, so components focus inside `onShow` after `nextTick`. It records the opener just after `show` and restores focus on hide, so focusing synchronously would overwrite the opener.
- **PrimeVue `Drawer` behaves differently from `Dialog`** (`NavMenu`).
  - It focuses its own close button when it opens.
  - It does **not** give focus back to the button that opened it, so `NavMenu` does that on `after-hide`.
  - Its close button's label defaults to PrimeVue's English locale ("Close"), so `close-button-props` passes the French one.
  - In unstyled mode it still runs its `p-drawer` transition, so the slide-in is styled through those class names.
- **The search page renders results from `result.query`**, the query the data answers; controls render from the route. On a client change Nuxt seeds a new `useAsyncData` key with the previous data, so the URL's query would describe results it did not produce.
- **`nuxt-security` decisions** are explicit in `nuxt.config.ts`, each with its reason:
  - `corsHandler`, `xssValidator`, `removeLoggers` and `rateLimiter` are off.
  - The CSP is enforced, with nonces and `'strict-dynamic'`.
  - It is applied only to rendered HTML, so static `/_nuxt/*` files, the map worker included, carry none (#32).
  - The map origin in the CSP is fixed at build time (#33).
  - `img-src` allows the backend's storage origin (`NUXT_MEDIA_ORIGIN`), also fixed at build time (#28).
- **Playwright's readiness probe is `/`.** A server error on the home page stops the test server from starting, so no test runs at all.
- **The visitor crosses in-process calls by header, never by context.** Nitro gives an internal fetch only `_platform` and `waitUntil`. The middleware writes the visitor into the request's own headers with a per-process key; `useRequestFetch()` forwards them.
- **`NUXT_MEDIA_ORIGIN` must equal the origin of the backend's `APP_URL`,** or every photo is blocked by the CSP. It is read at build time, like the map origin. `test/e2e/api.test.ts` checks the two agree.
- **A request that follows user input must ignore stale answers.** On a slow network answers arrive out of order: the filter sheet once labelled its button with the count of an earlier selection (#53). Number the requests and let only the latest write; `FilterSheet.vue` `refreshCount()` shows the pattern.
- **`test:browser` refuses a build older than the source** (`test/browser/global-setup.ts`, #51). It runs `.output`, so a stale build once failed a correct test and could as easily pass a broken one.
- **A regex inside a template literal needs `\\s`.** `` `\s` `` is a plain `s` in JavaScript, so `` new RegExp(`${n}\s`) `` silently never matches. Edit such strings with an editor, not through a shell, which can strip a level of escaping.
- **`npm audit` still reports three packages, and each has a reason** (measured 2026-10-12, #40). None of them is in `.output`: they are development and build tooling.
  - `simple-git`, through `@nuxt/devtools`: the patched 4.x has no default export, and DevTools 3.4 imports one. An `overrides` entry makes `nuxt dev` fail on start; it was tried and removed. Re-check when `@nuxt/devtools` 4 is stable.
  - `braces` and `node-forge`: both are on their latest release, so no patched version exists yet.
- **The account token never reaches the browser.** It is sealed in the HttpOnly `__Host-drym_session` cookie, and `server/utils/laravel.ts` adds it to the calls. Pages get the snapshot (`useAccount()`), never the token; `test/e2e/account.test.ts` checks it.
- **The session is written only in requests the browser sends.** A `Set-Cookie` written inside a server render's internal `useRequestFetch()` call is lost. Server rendering only reads the session.
- **Email links in browser tests come from Mailpit** (`test/browser/mail.ts`), never from `laravel.log`, which loses entries when requests run in parallel on Windows (drim-home#281).
- **A class name can be a Tailwind utility.** Ours was once `row-2`, which Tailwind reads as "grid row 2", and it moved the phone above the names. Check a new class name against Tailwind's.
- **PrimeVue 4.5.5's `Menu` activates only links from the keyboard.** A button item needs its own click handler, as in `AccountMenu.vue`.
- **`nuxt-security` refuses an upload over 8 MB by default**, before our route runs. The two upload routes raise it in `routeRules` (`UPLOAD_CEILING`), and the exact limits per file are `runtimeConfig.public.uploads`. A new upload route needs both, and an entry in `UPLOAD_ROUTES` (`server/utils/csrf.ts`). `test/e2e/account.test.ts` sends files close to the promised size.
- **Agent pages read their own records in the browser only** (`useOwnData()`), once the email is confirmed, and number their requests. `useLeaveGuard()` asks before unsaved changes or running uploads are lost.
- **`test/browser/agent-stubs.ts` holds the invented agent world** for the layout gates and for rare answers. The full journey in `agent.spec.ts` runs against the real backend.
- **The end of a plan is decided by Laravel** (`plan_end` and `last_plan_end` in `/my-listings`). `app/utils/plan-end.ts` only words it. The reminder email opens `/agent/annonces/garder`: keep that address, or change it in `PlanEndingNotification` too.
- **A fixed route beside `/api/agent/listings/[id]` breaks the types of every call that builds that address.** That is why the choice is sent to `/api/agent/kept-listings`.
- **Laravel prepares photos in a queue, a moment after the upload.** CI does it at once, a local backend doesn't, so a test must wait until `processing` is 0.
- **A `node_modules` folder in a parent directory hides a broken install.** Node resolves upwards, so a missing package is silently taken from there, and the error then names a path outside the project. If a stack trace does, look for one.

## References

- Phase A spec: `docs/superpowers/specs/2026-09-20-client-app-mockups-design.md`
- Phase C2 (accounts) spec: `docs/superpowers/specs/2026-10-19-client-app-phase-c2-accounts-design.md`; its section 3 has the "as built" reasons
- Phase B spec: `docs/superpowers/specs/2026-10-05-client-app-phase-b-design.md`
- Stages 2-3 plan: `docs/superpowers/plans/2026-10-10-client-app-phase-b-stages-2-3.md`
- The mockup `design/mockups/hifi-review.html` and its gates `design/mockups/verify-*.mjs` (`npm run verify:mockups`)
- Map tile source decision: drim-home-fo#3 (open)
