# Hi-fi mockups (Phase A)

`hifi-review.html` is the artifact reviewed for the visual language: three
screens, six breakpoints, French copy.

## Checks

    npm run verify:mockups    # all three, in order

or individually:

    node design/mockups/verify-contrast.mjs   # WCAG AA on every rendered pairing
    node design/mockups/verify-copy.mjs       # money-custody copy, French, components in markup
    node design/mockups/verify-artifact.mjs   # builds, then checks the publish contract

All three must exit 0 before publishing, and CI runs them on every push and on
every PR into `main` (`.github/workflows/mockups.yml`). They import nothing but
node builtins, so CI needs no install step.

## Publishing

**Since 2026-12-25, designs are reviewed in Figma**, in the file "DrymHome – Client
app mockups": one board for approved screens and one for screens to review, at 375
and 1280 px. The artifact links below are the earlier reviews.

**Published:** https://claude.ai/artifact/VQmiocCSEAH1SUMy3oGrmC (v1, 2026-10-05)

**Phase C2 review:** https://claude.ai/artifact/Fau69cJSJN6pEqHEgsEoKY (2026-10-20). Artifacts
belong to the account that published them. The session that added the C2
account screens ran under a different account, which can't open the URL above,
so it published this one. Same page, same gates; it adds the C2 screens. Keep
publishing C2 work here from that account. From the original account, republish
to the URL above instead, and record which URL a version went to.

The earlier artifact (`1ofPMexVhMvTrkrGJPJJpb`) was deleted on 2026-10-05. A deleted
artifact cannot be republished in place — the URL is gone for good and a new publish
mints a new one, so the table below restarts its numbering here.

Record the source commit beside the version whenever you republish, so the
page under review and the branch can never drift apart unnoticed:

| version | source commit |
|---|---|
| v1 | `3448366` |
| v2 | `7678d62` |
| v3 | `0c0068e` |
| v4 | `72e2e9e` |
| v5 (old URL) | `d5a1620` — never published; old artifact already deleted |
| **new v1** | `75cb65f` — first publish at the new URL, Montserrat |
| **C2 v1** (`Fau69cJ…`) | `70acb45` — the Phase C2 account screens and states |
| **C2 v2** (`Fau69cJ…`) | `2e68c70` — the app's mobile menu: the button in every top bar, and the open Drawer |
| **C2 v3** (`Fau69cJ…`) | `aef2285` — the app's touch-target sizes (44px below lg, compact from lg), chip type, 5/4/3/2 masonry, 1280px wrapper |
| **C2 v4** (`Fau69cJ…`) | `1c332af` — one call to action in the top bar, "Se connecter" (user's review comment) |
| **C6 v1** (Figma, not `Fau69cJ…`) | `c84f8c0` — the agent listing screens: identity check, agent home, property and photos, listing editor, my listings, back live, and their states |

Publish `dist/hifi-review.artifact.html`, not `hifi-review.html`. Build it with:

    node design/mockups/build-artifact.mjs

The platform supplies `<!doctype>`, `<html>`, `<head>` and `<body>`, so the built
file starts at the `<meta charset>` and carries the page's own `<title>` and
`<style>`; publishing the source file directly would nest a second document.

To update the artifact rather than create a second one, pass the URL above as
`url` from any conversation. Publishing without it creates a separate artifact.

## Agent listing screens (C6): where they depart from the wireframes

- **No separate "Properties" page.** An agent thinks in listings, so a property is reached from its listing, and "Nouvelle annonce" asks which property when some exist.
- **Two steps:** the property and its photos, then the offer.
- **No "Upgrade" button** until `/tarifs` exists. At the limit, the screens say to archive a listing.
- **Photos only.** Videos wait for drim-home#261, because they keep their location data.
- **The agent's tabs** stay visible on a phone. A renter opening the identity page doesn't see them.

## Rules that outlive this file

- `--color-trust` styles verification affordances only.
- Rent and sale are peers. A sale price is absolute; only a rental carries
  `/mois`. `verify-copy.mjs` fails if the sale screen prices anything per month,
  because the tile and price components are shared between the two modes.
- Nothing in the filter strip may be reachable only by scrolling: below `lg` the
  chips collapse into a sheet whose action bar is pinned, so the result count is
  always visible.
- The frame is light-only; the review chrome may follow the platform theme.
- The frame must BE the width the caption states. No `max-width` on `.device`,
  and its scrollbar stays hidden — a border or a scrollbar eating inline size
  fires every container query one step early, which is how a reviewer concludes
  a layout decision was never built.
- The caption reports the MEASURED width, not the requested one.
- `.device` is a bounded scrollport (`--frame-h`), because sticky filter bars,
  map columns and mobile action bars cannot be reviewed in a frame that never scrolls.
- A gate that checks markup must be proven to FAIL on stripped markup while the
  stylesheet is left intact. `.btn--primary` as a substring only ever matched CSS.
- Every gate is proven in BOTH directions before it is trusted — failing on a
  real violation, passing on the real page. A check that rejects everything is
  indistinguishable from a correct one if you only test rejection.
- Publish `dist/`, never the source. `verify-artifact.mjs` enforces that, plus
  the title rule and the origin allowlist; a blocked origin fails silently at
  view time, so the page just renders without its fonts and nothing says why.
- Copy inside a frame is French; the chrome is English.
- French elision uses the typographic apostrophe ’ (U+2019), never ASCII `'`. Edit with a UTF-8-aware tool; a shell one-liner on Windows drops the character silently.
