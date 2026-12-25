# Phase C2: accounts

**Date:** 2026-10-19
**Status:** approved 2026-10-19. Amended the same day while planning (marked *planning*): five account emails, not four; case-insensitive addresses (drim-home#225); how sessions avoid internal-call cookies; how CI reads email links; the open questions settled.
**Repositories:** `drim-home-fo` (client) and `drim-home` (backend). Four PRs: the mockups, two backend, then the client.
**Issues this phase resolves:** drim-home#223 (French messages and paths), drim-home#224 (account limits per device), drim-home#225 (email addresses matched whatever their case, *planning*), drim-home#167 (the neighbourhood list). It also covers the `/connexion` and `/inscription` part of drim-home-fo#24, which stays open for `/tarifs`.

## Why

C1 put the public pages on live data. Nobody can have an account yet, so nothing that needs one can be built: saved listings (C4), visit requests (C5), messages, or the agent listing flow. C2 adds sign-up and sign-in for renters and agents, the account screens around them, and the security the first state-changing requests need.

The backend already has the whole account API (sign-up for each role, sign-in, email confirmation and change, password reset, sessions). This phase is mostly client work, plus four backend gaps found while designing it (Section 4).

## The phase this belongs to

Phase C's parts are set in the C1 spec: **C2 accounts** (this spec), **C3 social sign-in**, **C4 saved listings**, **C5 visit requests**. Each reuses C1's data path, and C2 adds the token in one place.

Found while designing C2, and kept out of it:
- **Messages and `/tarifs` have no part yet** (drim-home-fo#64). To be placed when this phase ends.
- **Real agencies,** with members joining by invitation and a verified name, wait until after the agent listing flow (drim-home#222, decided by the user 2026-10-19). C2 keeps the agency name as text.
- **The figure and listing draft from an agent's walk-through video** (drim-home#221) needs accounts and the listing flow first.

## Scope

**In scope:**
- hi-fi mockups of every C2 screen, approved before anything is built (Section 1);
- the seven account screens, the signed-in top bar and the email-confirmation banner (Section 2);
- the session on the Nuxt server, the token kept out of browser JavaScript, and the CSRF defences the C1 spec deferred to C2 (Section 3);
- the backend changes: French messages and paths, device-aware account limits, the full neighbourhood list, and agent areas stored as list references (Section 4);
- the tests and CI that prove all of it (Section 5).

**Out of scope:**
- Google, Facebook and Apple sign-in (C3). The screens leave room for them; no disabled buttons appear before then;
- submitting ID documents. Renters get it in C5, and agents reach the same screen. Until then an agent's status says what comes next;
- phone sign-in and OTP (deferred to post-revenue);
- the admin app, including a screen for reviewing proposed neighbourhoods (Section 4);
- deployment.

## 1. Design first: the mockups

**Process.** Following Phase A's, nothing new:
- The screens are added to the hi-fi review page (`design/mockups/`) at all six breakpoints, with French copy.
- They pass the existing gates (contrast, copy, artifact) and are published to the existing artifact (https://claude.ai/artifact/VQmiocCSEAH1SUMy3oGrmC, updated in place as `design/mockups/README.md` describes).
- **The user approves them before the client PR starts.**

**What is drawn:** the seven screens of Section 2, plus:
- the top bar, signed out and signed in, and the mobile menu;
- the email-confirmation banner;
- the message shown when a gate blocks an action ("Confirmez votre adresse e-mail pour enregistrer cette annonce");
- the agent's review status on `/compte`;
- error, rate-limit and success states of every form.

**Starting points:**
- **The approved round-2 wireframe** (`design/wireframes/public/auth.html`). At `lg` and above, a brand panel sits beside the card; below `lg` the panel drops and the card is centred with its own logo. The renter/agent toggle comes from the wireframe too.
- **The wireframe's "social sign-in only, no passwords" note is superseded** by the C1 spec's order: email and password first, social sign-in in C3. The card keeps space above the form for the C3 buttons.

**Rules that apply:**
- PrimeVue 4.5.5 components first (unstyled, styled through `pt` and tokens), never hand-built controls; PrimeIcons first.
- The mobile menu is a Drawer opened by `pi-bars`.
- Every screen is verified at `<sm`, `sm`, `md`, `lg`, `xl` and `2xl`.

## 2. The screens

| Path | What it does | Laravel |
|---|---|---|
| `/connexion` | Email and password. Links to "Mot de passe oublié" and to `/inscription`. On success, back to `retour` (Section 3) | `POST auth/login` |
| `/inscription` | One form with the toggle "Je cherche un logement" / "Je suis agent". Fields below | `POST auth/register`, `POST auth/register/agent` |
| `/mot-de-passe-oublie` | Email only. **Always the same confirmation**, whether or not the account exists, as the backend answers | `POST auth/password/forgot` |
| `/nouveau-mot-de-passe` | Opened from the reset email (`?token&email`). New password twice. On success, to `/connexion` with a confirmation. The URL carries a live reset token, so the page sends `Referrer-Policy: no-referrer` and its query is never logged | `POST auth/password/reset` |
| `/email-confirme` | Where the confirmation link lands (`?status=success \| already-verified \| invalid`). On `invalid`, offers a new link to a signed-in user. The email is often opened on another device, so a signed-out visitor is offered "Se connecter" | redirect from `auth/email/verify` |
| `/email-modifie` | Where the email-change links land (`?status=success \| cancelled \| invalid \| unavailable`) | redirect from `auth/email/change/confirm\|cancel` |
| `/compte` | First and last name and email, with a pending new address if any. Names and phone are editable once the email is confirmed (*my call*; the avatar waits for a later phase). Change email, resend the confirmation, the sessions list, "Se déconnecter partout", and an agent's review status. Signed-out visitors are sent to `/connexion?retour=/compte` | `GET auth/me`, `PATCH profile`, `POST auth/email/change`, `POST auth/email/resend`, `GET auth/sessions`, `DELETE auth/sessions/{id}`, `POST auth/logout-everywhere` |

**The sign-up fields:**
- **Everyone:** first name, last name, email, password and its confirmation. The backend's rules apply: 8 characters minimum, confirmed. Phone is optional.
- **Agents also give:**
  - **the agency name**, labelled as the name they work under, even alone;
  - **their neighbourhoods**, picked from the list search uses, at least one. Below the picker, "Mon quartier n’est pas dans la liste" lets them type a name, which is saved as a proposal (Section 4). No agent is ever blocked by a missing entry.
- **No country question at launch (user, 2026-12-25).** The launch is in Cameroon only, so the form has no "Pays" field and always sends `CM`. The next lines describe the field to bring back with a second country.
- **Country, asked in the form.** A "Pays" field, pre-filled with Cameroun, lists the active countries with French names (`Intl.DisplayNames`, since the table's names are English) and is sent as `country_iso_code`.
  - **Why not confirm afterwards,** as first sketched: the country decides which listings an account sees, so the backend deliberately keeps it out of profile updates (`UpdateProfileRequest`). A wrong guess from the connection (a VPN, roaming) could never be corrected.
  - An explicit country also means the backend never raises `requires_country_confirmation`.
- **Referral.** `/inscription?parrain=CODE` fills in the code, which the backend turns into a grant for both people.
  - **An unknown code fails the sign-up in the backend** (validated as `exists`). When a 422's only error is `referral_code`, the Nuxt server retries once without the code, and the page says the code wasn't recognised and the account was created without it.
- **The terms line** ("En continuant, vous acceptez les Conditions et la Politique de confidentialité") is from the wireframe.

**After sign-up:**
- **The person is signed in and back on the page they came from.**
- **A banner** shows "Confirmez votre adresse e-mail" with the address, "Renvoyer" and "Ce n’est pas la bonne adresse ?" (the email change, which the backend allows before confirmation for exactly this case).
- **Until confirmation** they browse like a guest. Laravel refuses the account's other actions (`EMAIL_VERIFICATION_REQUIRED`), and the client shows the gate message from Section 1.
- **An agent** also sees their status on `/compte`, from the account's `publishing` value:
  - awaiting identity: they can prepare listings, publishing waits for the identity review, and the next step is stated;
  - enabled;
  - suspended.

**The top bar:**
- Signed out: "Se connecter" and "Créer un compte".
- Signed in: the first name, opening "Mon compte" and "Se déconnecter".
- Below `lg`, both sets live in the Drawer.

## 3. The session and its security

**Where the token lives.**
- Sign-in and sign-up return a Sanctum token. **It stays on the Nuxt server,** sealed (encrypted and signed) into a session cookie with h3's built-in `useSession`. That's no new dependency: h3 1.15 ships it.
- **Cookie:** `__Host-drym_session`, with `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` and no `Domain`. It lasts as long as the token: 30 days, the backend's `SANCTUM_TOKEN_TTL_MINUTES` default.
- **The sealing secret** is server-only runtime config, `NUXT_SESSION_PASSWORD`, at least 32 characters. **The server refuses to start in production without it,** because a missing secret must never fall back to a default.
- **Why not browser storage:** any script on the page could read a token there. A cross-site scripting bug would then become a stolen account, not just a defaced page.

**What the session holds:** the token, plus a small snapshot for the top bar (first name, role, whether the email is confirmed, an agent's publishing status). *My call:*
- the top bar renders without a call to Laravel on every page;
- **Laravel stays the authority on every action**, since each one carries the token;
- the snapshot is refreshed from `auth/me` on account pages and after each account action.
- *Planning:* it's built from the sign-in and sign-up responses, which already carry roles and publishing status. A signed-in visitor's snapshot is also refreshed once per full page load, in the background, which catches tokens revoked elsewhere.
- *Planning:* **session writes happen only in requests the browser itself sends** to `/api/auth/*`. Server rendering only reads the session, and `/compte` loads its data in the browser. A cookie set inside an internal call therefore never matters.

**The data path.**
- `laravel()` gains the method, a JSON body and the session's token (`Authorization: Bearer …`), added in one place. GET callers are unchanged.
- The token is never logged, as C1 already rules for headers.
- Each action is a Nuxt server route under `/api/auth/*`; the browser never talks to Laravel.
- **`device_name`** is sent at sign-in, derived from the browser's user agent ("Chrome · Android"), so the sessions list on `/compte` reads well (*my call*).

**When the token stops working.**
- Laravel answering 401 (expired, revoked, signed out elsewhere) clears the session, and the page renders signed out.
- Signed-in-only pages send the visitor to `/connexion?retour=…`.
- **Suspended accounts** (`ACCOUNT_SUSPENDED`) get the same treatment, with a plain message.

**Signing out:**
- "Se déconnecter" revokes the token in Laravel, then clears the session.
- "Se déconnecter partout" revokes every token.

**Coming back to where you were (`retour`).**
- Only relative paths on this site are accepted: starting with `/`, never `//` or `/\`, no scheme. Anything else falls back to `/`.
- **Why:** an unchecked `retour` turns the sign-in page into an open redirect, the classic way phishing links borrow a real site's address.
- *As built (C5):* `safeReturnPath` checks the path **after the browser's own rules are applied**. `/.//evil.example` looks harmless, but resolves to `//evil.example`. Encoded slashes at the start (`/%2F`, `/%5C`) are refused too, because a proxy may decode them.

**Account routes and state, as built (C5).**
- **The account state is filled on the server.** `server/middleware/account.ts` opens the session for page requests only, and `account.server.ts` copies the snapshot into `useState('account')`. The page therefore renders signed in at once, and holds the snapshot, never the token.
- **An action and the reading that follows it are separate results.** After an email change, a resend or a profile change, the server asks `auth/me` and refreshes the snapshot. If only that second call fails, the route answers 204: the change was made, and an error would invite the person to do it again.
- **`refresh()` signs out only on a 401.** When Laravel is down, the page stays as it was. It also ignores an answer that arrives after the account changed, so a slow refresh can't undo a sign-out.
- **A session id must be a number of at most 18 digits,** or the route answers 404 without calling Laravel. Anything else could change the path of the call.
- **`PATCH /api/auth/profile` sends the names, the phone and an agent's three fields, and nothing else.** Laravel accepts the names and the phone since drim-home#280.

**The sign-in and sign-up pages, as built (C6).**
- **The state comes from the answer.** `useAccount()` has `signIn()` and `signUp()`, which store the snapshot the route returns. A second call through `refresh()` could fail and show a signed-in person as signed out.
- **One place handles a submission.** `useSubmission()` refuses a second send while one is pending, puts Laravel's messages under their fields and focuses the first one, and shows a notice for anything no field can show. C7 and C8 reuse it.
- **A 429 comes in two forms.** The route limiters send `Retry-After`: the button stays disabled for that long. The lock after too many wrong passwords sends none and words the wait in `errors.email`, so that sentence is shown (drim-home#277).
- **A form submitted before the page is ready can't leak the password.** The forms are `method="post"` and their inputs have no `name`, so nothing reaches the address bar. `useTypedText()` keeps what was typed or filled in before Vue took over, which it would otherwise erase.
- **Every link to sign-in carries `retour`.** Three links (save a listing, request a visit, create an alert) still sent `redirect`, which nothing reads. `pageToComeBackTo()` never uses an account page as the place to return to, because the reset link's address holds a secret.
- **After a dropped referral code** the page stays and says so, with "Continuer". Going back at once would hide the message.
- **"Afficher" is a PrimeVue `Button` beside an `InputText`,** not PrimeVue's `Password`: its toggle is an icon that the keyboard can't reach.
- **A proposed neighbourhood still in its field is sent too,** so nobody loses it by not pressing "Ajouter".
- **The layout gate also refuses** a control that leaves its form and a button that cuts its text. Both happened here and the old checks passed.

**The password and email pages, as built (C7).**
- **The reset page sends `Referrer-Policy: no-referrer`** through a route rule, with or without a final slash, and leaves by replacing its history entry, so "back" never reopens the address that holds the token.
- **A reset ends every session in Laravel.** If this browser was signed in, it asks the server again before going to `/connexion`, or the page would still look signed in.
- **An expired or used reset link** answers 422 with `INVALID_RESET_TOKEN` and no field, so it has its own sentence and a button to ask for a new link.
- **"Continuer" goes back to the page left at sign-up.** The email link can't carry it, so sign-up keeps it for a day in the `drym_continue` cookie, a path and nothing else. It passes through `safeReturnPath()` when read, because a cookie can be edited.
- **`/email-confirme` doesn't call `refresh()` itself.** An email link always loads the whole page, and `account-refresh.client.ts` already refreshes then.
- **An unknown or repeated `status`** shows the "no longer valid" copy.

**The account page, as built (C8).**
- **The full account stays out of the rendered page.** The server draws `/compte` from the snapshot. The email, phone and the rest arrive by the browser's own call and live in `useState('account-details')`, which signing out empties.
- **The form sends only what changed.** An agent whose name is locked can still change their phone, and an account with no last name isn't refused for it.
- **Laravel decides whether a name is locked.** It is locked once the identity is verified and during the review (drim-home#275, #279). The page doesn't know the review's state, so the refusal shows under the field after "Enregistrer".
- **A 401 on any account action** signs the browser out, and `/compte` then goes to sign-in and comes back after. Signing out from `/compte` ends on the same page.
- **A sign-out that the browser could not send says so** on every page: on a shared computer, nobody should walk away believing they left. When Laravel does not confirm the sign-out, the browser is still signed out, since keeping someone signed in on a shared computer would be worse. The token may stay valid in Laravel for up to 30 days, so the page says so and points to "Se déconnecter partout" (#77). A 401 or a suspension leaves nothing to close, so there is no message.
- **The banner is hidden on `/email-confirme`,** where it would contradict "Adresse confirmée" until the refresh answers.
- **`AccountMenu` presses the sign-out button itself on Enter.** PrimeVue 4.5.5's `Menu` only activates links from the keyboard.
- **The class is `fieldpair`, not `row-2`:** Tailwind reads `row-2` as "grid row 2", which put the phone above the names.
- **The name in the top bar opens the menu at every width,** beside the Drawer, as the approved mockup draws it.
- **The browser gates reuse one real sign-up per run,** with fixed answers for the account and the sessions, so the layout checks stay clear of Laravel's rate limits.

**The browser journeys, as built (C9).**
- **Emails are read from Mailpit, not from Laravel's log.** In local Docker, requests that write the log at the same time overwrite each other: 42 of 240 entries survived in a test (drim-home#281), so journeys failed at random. The backend needs `MAIL_MAILER=smtp` and `QUEUE_CONNECTION=sync`.
- **The link is really opened in Laravel, then its redirect is followed on the test server.** Laravel sends people to `FRONTEND_URL` (port 3000), and the browser tests run on port 3123.
- **A proposed neighbourhood carries "proposé"** and a line saying it is added after a check, as the mockup shows. C6 had only the dashed border.
- **Right after sign-up the banner doesn't name the address:** the page only holds the snapshot until the full account is read.

**CSRF.** The defences the C1 spec decided, landing with the first state-changing requests:
- `SameSite=Lax` on the session cookie;
- no state change on `GET`;
- a server middleware on every non-GET `/api/*` request, refusing anything whose `Origin` is not this site, or which has no `Origin` and a cross-site `Sec-Fetch-Site`. "This site" comes from server config, `NUXT_SITE_ORIGIN` (*my call*), not from the `Host` header, which a proxy may rewrite;
- JSON-only bodies for actions: anything not `application/json` is refused, so a plain cross-site form can't post one;
- the `__Host-` prefix and the enforced CSP.

CSRF tokens stay out: they add a dependency and little protection on top of these.

**No shared caching of personal pages.** A page rendered for a session is sent with `Cache-Control: private, no-store`, and the cached reference routes from C1 never read the session. One renter's name must never be served to another from a cache.

**Errors.**
- **Per-field errors.** Laravel's 422 `errors` show under their fields. They are French after Section 4, so the client shows them as they are.
- **Gate codes** (`EMAIL_VERIFICATION_REQUIRED`, `ACCOUNT_SUSPENDED`, `AGENT_NOT_APPROVED`) map to the client's own French copy.
- **A 429** shows how long to wait, from `Retry-After`.

## 4. Backend changes

**1. French messages and paths** (drim-home#223).
- `lang/fr/{auth,passwords,validation}.php`, at least for the rules the account forms use, and `APP_LOCALE=fr`. Sign-in failures (`auth.failed`, `auth.throttle`) and form errors then reach the user in French.
- The five account emails are rewritten in French, as translation strings: confirmation, password reset, password changed, and the two email-change messages. (*Planning:* the draft said four and missed "password changed". The new-device notification sends no email.)
- The framework's mail template strings ("Hello!", "Regards,", the fallback-link line) get French versions in `lang/fr.json`.
- Their links and redirects move to `/email-confirme`, `/email-modifie` and `/nouveau-mot-de-passe`.
- `/listings`, `/subscriptions` and the web-push paths move later, with their screens.

**2. Account limits per device** (drim-home#224).
- The `register`, `login` and `password-reset` limiters key on the visitor's device, as C1 did for `api` and `public`, under a higher per-IP ceiling. The values come from config, like C1's, with defaults the plan sets.
- The per-email budgets stay as they are. They protect one account from password guessing, and one inbox from being flooded with reset emails, whatever the device.

**3. The neighbourhood list** (drim-home#167).
- Today the list has 13 Douala neighbourhoods; Ndogbong, Bonamoussadi and Logbessou are missing.
- C2 seeds the full list, with a centroid for each neighbourhood (#165's map pins use them) and **alternative spellings** (an agent's own post wrote "ndobong"). The location tree carries them, so the picker matches them while the agent types.
- **Source:** OpenStreetMap (`place=suburb|neighbourhood|quarter`) is the likely one, and needs ODbL attribution. Its coverage of Douala is unverified, because the service was unreachable from the dev machine.
- **The user reviews the list before it is committed.** They know the city; nobody else on the project does.
- Seeder rules as everywhere: pinned uuids, never overwriting an admin-edited row, and concurrent indexes for any new index.

**4. Agent areas as list references.**
- `zone_coverage` becomes a list of neighbourhood uuids, validated against the list, with at least one at agent sign-up.
- A new field holds **proposed names** for review.
- **Existing free-text values migrate:** names that match an entry (alternative spellings included) become references, and the rest become proposals.
- Public and admin payloads show names, as now. The agent review payload also shows the proposals, so the reviewer sees them. The owner's account payload (`auth/me`) carries the references and proposals, because it's the one account endpoint an unconfirmed user can reach (*planning*).
- *Planning:* the demo seed writes no agent areas today, so it needs no change (this line used to say it writes references).
- **Why references:** a corrected spelling or a merged entry then fixes every profile at once, and an agent's areas mean exactly what search means.

Each backend PR carries its devLog and prodLog entries. The prodLog lists `APP_LOCALE=fr` and the new limiter settings.

## 5. Tests and CI

Every test is proven by breaking the code it protects, and watching it fail.

**Backend:**
- for each email: the subject, the action label and the link path, in French;
- a failed sign-in reads in French;
- two devices behind one IP get separate sign-up budgets, the ceiling still caps across devices, and the per-email budgets still cap across devices;
- zone references: unknown uuids are refused, proposals are kept, and the migration maps known names and keeps the rest as proposals;
- the neighbourhood seeder: pinned uuids, safe to run twice, and it doesn't overwrite admin edits.

**Client unit and component tests:**
- `retour` validation, against a table of hostile inputs;
- the CSRF middleware refuses each forbidden case and accepts same-origin JSON;
- every form state from the mockups.

**Client end-to-end tests, against the seeded Laravel:**
- the session cookie's attributes;
- **the token never reaches the browser:** its value appears in no HTML and no JSON response the browser receives;
- a 401 clears the session;
- signing out revokes the token in Laravel.

**Browser tests:**
- **renter:** sign up, confirm the email, sign out, sign back in, return to the starting page;
- **agent:** sign up with a listed neighbourhood and a proposed one;
- password reset;
- email change;
- every screen at the six breakpoints, with the CSP violation check from C1.

**CI:** the client workflow already runs against a seeded Laravel. The browser tests need the links from the emails Laravel sends; how they get them is settled first (below).

## 6. Order of work

1. **Mockups PR (`drim-home-fo`):** the screens in the review page, the gates green, published, and approved by the user.
2. **Backend PR: messages and limits (`drim-home`):** #223 and #224. It doesn't wait for the mockups.
3. **Backend PR: neighbourhoods (`drim-home`):** #167 and the zone references. It waits on the user's review of the list.
4. **Client PR (`drim-home-fo`):** the screens, the session, CSRF, the tests, CI and the README. It merges after both backend PRs, and is tested against a same-named backend branch while they're open.

**What the user provides:**
- approval of the mockups;
- review of the neighbourhood list before it is committed;
- `NUXT_SESSION_PASSWORD` for each deployed environment, at deployment time.

## Success criteria

1. A renter and an agent can each sign up, confirm their email, sign out and sign back in, in French end to end, emails included, locally and in CI.
2. The token never reaches the browser, and the tests prove it.
3. Every state-changing request from another origin, or without a JSON body, is refused, and the tests prove each case.
4. `retour` cannot send anyone off the site.
5. An agent can pick any Douala neighbourhood on the reviewed list, or propose one, and their areas are stored as references.
6. Strangers on one IP don't share a sign-up or sign-in budget, and each email's budget still holds.
7. Every C2 screen matches its approved mockup at all six breakpoints, with no CSP violation.

**After the final review, as built (C10).**
- **Someone signed in is never sent to sign in again.** "Demander une visite", "Message", the heart and "Créer une alerte" lead a visitor to `/connexion`. Signed in, they show a short message: confirm your email first, or this is coming soon. The features arrive in later phases (*my call*, `useMemberAction`).
- **`/connexion` and `/inscription` send a signed-in person on to `retour`,** except after a password reset (`reinitialise=1`), whose confirmation is on that page.
- **A suspension ends the session like a 401.** Laravel's own sign-in accepts a suspended account, so `/api/auth/login` asks `/auth/me` with the new token before it starts a session. Only a 403 there stops the sign-in: if that check fails for another reason, the sign-in continues, because Laravel still refuses every later call.
- **The profile form compares with the details it was filled from.** When newer details arrive, the untouched fields take them and the typed ones stay, so saving never undoes a change made on another device.
- **The empty search used by the browser tests is found in the data** (`test/browser/empty-case.ts`). A fixed one in Bonapriso stopped existing on a fresh seed once the reviewed list had 97 neighbourhoods.

## Open questions, settled while planning

- **A session written inside an internal call:** avoided rather than answered. Session writes happen only in requests the browser sends (Section 3).
- **How CI gets the links in emails:** from Mailpit (`MAIL_MAILER=smtp`), with `QUEUE_CONNECTION=sync` because the account emails are queued. Locally, a browser run needs the same two backend settings, documented in the README.
- **`APP_LOCALE=fr` and the existing backend tests:** none asserts English text, and `phpunit.xml` pins `APP_LOCALE=fr`.
- **The neighbourhood source:** OpenStreetMap's query service is reachable through Python's TLS but answered 502 (busy) when tried, and curl's TLS fails on the dev machine. The plan retries, and falls back to the user exporting the list in a browser. The attribution is a line under the picker: "Liste des quartiers © contributeurs OpenStreetMap".
- **An admin way to add a proposed neighbourhood:** there is none, filed as drim-home#226.

## Decisions recorded

| Decision | Reason |
|---|---|
| Email and password first, social sign-in in C3 | Social sign-in waits on provider apps the user creates. The C1 spec's order supersedes the wireframe's "social only" note |
| The token lives only in a sealed, `HttpOnly` cookie on the Nuxt server, through h3's `useSession` | A script can't steal what it can't read, and h3 already ships sealed sessions, so no new dependency |
| The top bar reads a session snapshot; Laravel decides every action | No backend call per page view, with no loss of authority: each action carries the token |
| The agency name stays text in C2 (user, 2026-10-19) | Most agents work alone under their own agency name. Real agencies with members wait for #222 |
| Agents pick neighbourhoods from the list, with a proposal fallback (user, 2026-10-19) | Agents think in neighbourhoods, and their areas must mean what search means. The fallback means nobody is blocked by a missing entry |
| The full neighbourhood list is part of C2, reviewed by the user | Agent sign-up depends on it, and only the user knows the city well enough to check it |
| ID submission is not in C2 | Renters get it in C5, and agents use the same screen. C2 shows the status and the next step |
| French messages and emails come from Laravel (`APP_LOCALE=fr`) | Per-field errors then need no client-side translation table, and the first email a user receives is in their language |
| Account limits per device, under a per-IP ceiling | Shared mobile IPs must not let strangers lock each other out of signing up |
| No disabled social buttons before C3 | A button that does nothing reads as broken |
| Sign-up is for Cameroon only at launch, with no country field (user, 2026-12-25, drim-home-fo#73) | A country can't be changed later, and an account elsewhere would see no listings |
| A verified agent can't change their name (user, 2026-12-25, drim-home#275) | The identity check is about that name |
| *Superseded for the launch by the line above.* The country is asked in the sign-up form, pre-filled with Cameroun | It decides which listings an account sees and can't be changed afterwards, so a wrong guess from the connection must not be the default path |
| An unrecognised referral code costs the referral, not the sign-up | Nobody should lose their sign-up over a mistyped invitation |
| Email addresses are stored trimmed and lowercased, and matched the same way (*planning*, #225) | Phone keyboards capitalise the first letter, and PostgreSQL compares text case-sensitively. Without this, users are locked out, and one inbox can hold two accounts |
| Session writes only in requests the browser sends (*planning*) | Removes the unknown about cookies set inside internal calls, with no loss: account pages are private and need no server rendering |
