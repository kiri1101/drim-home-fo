# Client app mockups — design spec

**Date:** 2026-09-20
**Repo:** `drim-home-fo` (Nuxt 4 client app)
**Status:** approved in brainstorming; implementation plan to follow
**Precedes:** the Nuxt build (Phase B) and the remaining screen batches (Phase C+)

## Why this exists

The 34 lo-fi wireframes were approved on 2026-09-19 and every backend gap they exposed is now closed (epic #136). The wireframes settled *what is on each screen*; nothing has settled *what the product looks like*. This spec fixes the visual language and proves it on three screens before any of it is built, so the design system is decided once rather than negotiated per screen.

## Decisions taken in brainstorming

| # | Decision | Reasoning |
|---|---|---|
| 1 | **Artifact first, then build.** Phase A proves the visual language on three screens as a published artifact; Phase B builds it in Nuxt. | The wireframe review flow (comments, six breakpoints, review state in the artifact's own database) worked. Only the exploration is throwaway; the decisions it settles are carried into code unchanged. |
| 2 | **Warm shell; blue and teal demoted to trust semantics.** | The product's differentiator is verification in a market full of scams. If the whole page is blue, a blue "ID-checked" badge says nothing. Warm neutrals also flatter agent-uploaded photography, which is what the feed is made of. |
| 3 | **French default, English available**, mockups written in French. | Douala and Yaoundé are francophone. French runs ~20% longer than English, so layouts drawn in English break on translation — buttons, badges and single-line card titles first. |
| 4 | **Tailwind v4 tokens + bespoke components; PrimeVue unstyled only for hard widgets.** | Cards, tiles, chips and forms are plain markup and should look like DrymHome. Date-time picking, combobox, dialog focus handling and toasts are where hand-rolled accessibility fails quietly, so that behaviour is borrowed and styled with our own classes. |

## The design system

### Palette

| Role | Token | Value | Used for |
|---|---|---|---|
| Shell | `--color-shell` | `#FAF7F2` | Page background |
| Surface | `--color-surface` | `#FFFFFF` | Cards, tiles, sheets |
| Ink | `--color-ink` | `#1A1A17` | Primary text |
| Muted | `--color-muted` | `#6B6560` | Secondary text, meta |
| Hairline | `--color-hairline` | `#E7E1D8` | Borders and dividers |
| Action | `--color-action` | `#C2410C` | Primary buttons, links, active state |
| Trust | `--color-trust` | `#0F766E` | ID-checked badges, trust scores, confirmed visits — **and nothing else** |
| Warning | `--color-warning` | `#B45309` | No-show warnings, expiring plans |
| Danger | `--color-danger` | `#B91C1C` | Destructive actions, disputes |

**Trust colour is reserved.** The moment teal is used for a non-trust affordance, every verification badge on the platform loses its meaning. This is a rule the component layer enforces, not a convention.

Every text-on-background pairing must clear **WCAG AA** (4.5:1 body, 3:1 for large text and UI borders). Phase A ships a measured contrast table, not an assurance.

### Type

- **UI:** Montserrat — chosen by the user 2026-10-05, replacing Instrument Sans. Geometric rather than humanist, with complete latin-ext diacritics.
  - **Measured trade-off:** Montserrat sets the same French strings **8–16% wider** (avg ~12%). French already runs ~20% longer than English, so the two compound. The six screens were re-measured at all six breakpoints after the swap: **zero overflow, zero sub-44px targets** — the layouts absorb it because they were drawn in French from the start. What is gone is headroom: a label that fits today has less slack tomorrow.
  - **Carry into Phase B:** watch body legibility at 13–14px on low-end Android. Montserrat's wide, geometric letterforms are built for display sizes; if small text reads poorly on a real device, raise the body floor to 15px rather than switching face.
- **Display:** Fraunces — warmth for the home hero and section headings only.
- Self-hosted, subset to latin + latin-ext, **two weights per family** (UI 400/600, display 500/700). No webfont CDN: a blocked or slow third-party font request is a blank page on a bad connection.
- Scale: 12 / 14 / 16 / 18 / 22 / 28 / 36 / 48. Body line-height 1.5, headings 1.15.
- Both faces are provisional until seen on the artifact; the roles are not.

### Shape, depth, motion

- 4px spacing base: 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64.
- Radius: 10px cards and tiles, 8px inputs, full round on chips.
- **Structure is hairlines, not shadows.** One soft shadow exists, reserved for overlays and sheets. A feed where every tile is a photograph goes noisy the moment cards start floating.
- Motion: 120–180ms ease-out for press and hover, 200ms for sheets, everything suppressed under `prefers-reduced-motion`.

### Photography

Tiles reserve their space from the intrinsic width and height the API already returns on `MediaResource`. Reflow as images arrive is the worst failure mode of a masonry feed on a slow connection, and it is entirely avoidable. Tile ladder follows decision D5: 3–5 photos → 4:3 standard, 6–9 → 3:4 tall, 10+ → tall with a photo strip.

### Accessibility targets

WCAG AA contrast; visible focus on every interactive element; 44px minimum tap targets; the feed and map reachable by keyboard; `prefers-reduced-motion` respected. Verified at `<sm`, `sm`, `md`, `lg`, `xl`, `2xl` — the same six breakpoints the wireframes were reviewed at.

## The three signature screens (Phase A)

Chosen because between them they exercise every token: type scale, photo treatment, card and tile anatomy, trust badges, map styling, CTA hierarchy, and the public shell against the authenticated one.

### Home

Text hero in the display face on bone paper — **no photographic hero**, because a large hero image is the wrong first request on paid mobile data and the feed below is the actual draw. Search bar (neighbourhood combobox, louer/acheter, type, budget), neighbourhood chips, then the trust triptych: identity checked by a person, visits on record, reviews only from real visits. "Nouveautés cette semaine" renders the *same* masonry tiles as the feed, which proves the tile at low photo counts. Agent recruitment band, footer.

### Search feed

Decision D1 as drawn: masonry beside a sticky map from `xl`, and below `xl` a floating **Carte** button that swaps views. Sticky filter bar under the nav (type, prix, chambres, meublé, équipements, tri). Tile: photo, save control, photo count, price in tabular figures with FCFA, description line, neighbourhood, trust chip in teal. Map styled in muted paper tones so terracotta price pins read against it; the hovered pin inverts. The empty state offers to drop a filter or try an adjacent neighbourhood.

### Listing detail

Gallery grid (hero plus two, "voir les 8 photos"), facts grid, amenity chips. Booking card: price, the visit fee stated as **payée directement à l'agent**, and *Demander une visite* as the single primary action. Agent card underneath: name, agency, trust score, ID-checked badge, *Message*. On mobile the price and CTA become a sticky bottom bar. The trust block states plainly what the platform does and does not do — **no escrow, wallet, or "paiement sécurisé" language anywhere**, per the Pure-SaaS copy rules.

## Explicitly out of scope for Phase A

- **Dark mode for the product.** It doubles every token decision and the launch market does not need it. The artifact's own review chrome still follows the platform theme, as the wireframe artifact's did — the *frame* stays light because the product is light.
- **The logo mark.** A wordmark in the display face carries the mockups; a real mark is its own exercise once the palette is settled.
- **Animation beyond transitions.**
- **API wiring.** Phase B builds against fixture data; integration is a later phase, per the design-first workflow.

## Phasing

| Phase | Output | Gate |
|---|---|---|
| **A** (this spec) | One artifact: three screens, six breakpoints, French copy, contrast table | You approve the look |
| **B** | Nuxt stack, token layer, base components, the same three screens as pages on fixture data | Tests and a build; you approve on the running app |
| **C+** | Remaining 31 screens in batches — auth and onboarding (8), renter (9), agent (8), shared and settings (6) | Each batch its own plan and PR |

## Open questions for Phase B

- **Map library.** The backend serves pins from `GET /listings/map`; the renderer (MapLibre with a vector style, or Leaflet with raster tiles) is a Phase B decision, weighed on bundle size and offline behaviour on slow connections.
- **Rendering mode.** SSR against SEO for public listing pages versus a lighter SPA build. Public listing detail pages are the argument for SSR.

## Success criteria for Phase A

1. Every pairing in the contrast table clears AA, measured.
2. All three screens hold at all six breakpoints with French copy, with no overflow or reflow.
3. The trust colour appears only on trust affordances.
4. No money-custody language anywhere in the copy.
5. You approve the look, or the comments say precisely what to change.
