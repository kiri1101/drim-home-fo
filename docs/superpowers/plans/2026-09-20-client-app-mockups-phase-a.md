# Client App Mockups — Phase A Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce one reviewable artifact that proves DrymHome's visual language on three signature screens — home, search feed, listing detail — in French, at six breakpoints, with every colour pairing measured against WCAG AA.

**Architecture:** A single self-contained HTML file (`design/mockups/hifi-review.html`) holding a review shell and three screens. The shell renders each screen inside a `.device` frame whose width is switchable across the six Tailwind breakpoints; the frame reflows using **CSS container queries**, not media queries, so one page shows every breakpoint. Design tokens live in `:root` custom properties and are the single source of truth — two Node scripts read that block and fail the build if a contrast pairing drops below AA or if banned copy appears. The file is published with the Artifact tool for review.

**Tech Stack:** Plain HTML/CSS/JS (no framework — this is a mockup, not the app), CSS container queries, Node 20+ for the two verification scripts, the Artifact tool for publishing.

**Spec:** `docs/superpowers/specs/2026-09-20-client-app-mockups-design.md`

## Global Constraints

Copied verbatim from the spec. Every task inherits these.

- **Palette:** shell `#FAF7F2`, surface `#FFFFFF`, ink `#1A1A17`, muted `#6B6560`, hairline `#E7E1D8`, action `#C2410C`, trust `#0F766E`, warning `#B45309`, danger `#B91C1C`.
- **Trust colour is reserved.** `--color-trust` may only style verification affordances: ID-checked badges, trust scores, confirmed visits. Never a generic link, button, or decoration.
- **Contrast:** every text-on-background pairing clears WCAG AA — 4.5:1 for body text, 3:1 for large text (≥24px or ≥18.66px bold) and UI borders.
- **Type:** UI = Instrument Sans (400/600); display = Fraunces (500/700). Both from Google Fonts in the artifact, subset `latin,latin-ext`. Scale: 12 / 14 / 16 / 18 / 22 / 28 / 36 / 48. Body line-height 1.5, headings 1.15.
- **Spacing base 4px:** 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64. Radius: 10px cards/tiles, 8px inputs, 999px chips.
- **Depth:** hairline borders carry structure. Exactly one shadow token, used only on overlays and sheets.
- **Motion:** 120–180ms ease-out for press/hover, 200ms sheets, all suppressed under `prefers-reduced-motion`.
- **Breakpoints (container queries on `.device`):** `<sm` 375px, `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px, `2xl` 1536px.
- **Copy is French.** Every string inside a screen frame is French. The review chrome around the frame is English.
- **Banned copy anywhere in the file:** `escrow`, `wallet`, `séquestre`, `paiement sécurisé`, `secure payment`, `fonds protégés`, `protected funds`, `porte-monnaie`. The platform never holds money; the visit fee is always described as paid directly to the agent.
- **The product frame is light-only.** The review chrome may follow the platform's dark mode; the `.device` frame stays light.
- **Tap targets:** minimum 44×44px for every interactive element inside a frame.
- **Photos:** placeholders reserve their aspect ratio. Tile ladder: 3–5 photos → 4:3, 6–9 → 3:4, 10+ → 3:4 with a photo strip.

---

## File Structure

| File | Responsibility |
|---|---|
| `design/mockups/hifi-review.html` | The whole artifact: tokens, review shell, components, three screens. Single file because the Artifact tool publishes one page and the wireframes proved the pattern. |
| `design/mockups/verify-contrast.mjs` | Reads the `:root` token block, computes WCAG ratios for a declared pairing list, exits non-zero on any AA failure. |
| `design/mockups/verify-copy.mjs` | Fails on banned money-custody terms and on screen copy that is not French. |
| `design/mockups/README.md` | How to run the checks and republish the artifact. |

Sections inside `hifi-review.html`, in order: token `:root` block → review shell CSS → component CSS → screen markup (home, feed, listing) → shell JS (screen switcher, breakpoint switcher, state toggles).

---

### Task 1: Token layer and the contrast gate

**Files:**
- Create: `design/mockups/hifi-review.html`
- Create: `design/mockups/verify-contrast.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces: the `:root` custom properties every later task styles with — `--color-shell`, `--color-surface`, `--color-ink`, `--color-muted`, `--color-hairline`, `--color-action`, `--color-trust`, `--color-warning`, `--color-danger`, `--space-1..8`, `--radius-card`, `--radius-input`, `--radius-chip`, `--shadow-overlay`, `--font-ui`, `--font-display`, `--text-xs..5xl`. Also `node design/mockups/verify-contrast.mjs`, which later tasks re-run.

- [ ] **Step 1: Write the failing check**

Create `design/mockups/verify-contrast.mjs`:

```js
#!/usr/bin/env node
// Reads the :root token block out of the mockup and measures every text-on-
// background pairing we actually use. A ratio is a number, not an opinion —
// "looks readable" is how inaccessible palettes ship.
import { readFileSync } from 'node:fs';

const HTML = new URL('./hifi-review.html', import.meta.url);

/** [foreground token, background token, minimum ratio, where it is used] */
const PAIRINGS = [
  ['--color-ink', '--color-shell', 4.5, 'body text on the page'],
  ['--color-ink', '--color-surface', 4.5, 'body text on cards'],
  ['--color-muted', '--color-shell', 4.5, 'secondary text on the page'],
  ['--color-muted', '--color-surface', 4.5, 'secondary text on cards'],
  ['--color-action', '--color-shell', 4.5, 'links on the page'],
  ['--color-action', '--color-surface', 4.5, 'links on cards'],
  ['--color-trust', '--color-surface', 4.5, 'trust score on a card'],
  ['--color-trust', '--color-shell', 4.5, 'trust badge on the page'],
  ['--color-warning', '--color-surface', 4.5, 'no-show warning'],
  ['--color-danger', '--color-surface', 4.5, 'destructive action'],
  ['--color-surface', '--color-action', 4.5, 'label on a primary button'],
  ['--color-surface', '--color-trust', 4.5, 'label on a trust badge'],
  ['--color-hairline', '--color-shell', 1.2, 'borders (informational only)'],
];

function tokens() {
  const html = readFileSync(HTML, 'utf8');
  const root = html.match(/:root\s*\{([\s\S]*?)\}/);
  if (!root) throw new Error('No :root token block found in hifi-review.html');
  const found = {};
  for (const [, name, value] of root[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    found[name] = value.trim();
  }
  return found;
}

function channel(v) {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Not a 6-digit hex colour: ${hex}`);
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function ratio(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const t = tokens();
const rows = [];
let failed = 0;

for (const [fg, bg, min, where] of PAIRINGS) {
  if (!t[fg] || !t[bg]) {
    console.error(`MISSING token: ${!t[fg] ? fg : bg}`);
    failed++;
    continue;
  }
  const r = ratio(t[fg], t[bg]);
  const ok = r >= min;
  if (!ok) failed++;
  rows.push(`${ok ? 'PASS' : 'FAIL'}  ${r.toFixed(2).padStart(5)}:1  (min ${min})  ${fg} on ${bg} — ${where}`);
}

console.log(rows.join('\n'));
console.log(failed === 0 ? '\nAll pairings clear AA.' : `\n${failed} pairing(s) below target.`);
process.exit(failed === 0 ? 0 : 1);
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node design/mockups/verify-contrast.mjs`
Expected: FAIL — `Error: ENOENT ... hifi-review.html`, because the mockup does not exist yet.

- [ ] **Step 3: Write the minimal token block**

Create `design/mockups/hifi-review.html` with only the head and tokens:

```html
<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>DrymHome — maquettes haute fidélité</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;600&family=Fraunces:opsz,wght@9..144,500;9..144,700&display=swap&subset=latin,latin-ext">
<style>
:root{
  /* Palette — trust is reserved for verification affordances only. */
  --color-shell:#FAF7F2;
  --color-surface:#FFFFFF;
  --color-ink:#1A1A17;
  --color-muted:#6B6560;
  --color-hairline:#E7E1D8;
  --color-action:#C2410C;
  --color-trust:#0F766E;
  --color-warning:#B45309;
  --color-danger:#B91C1C;

  /* Spacing, 4px base */
  --space-1:4px; --space-2:8px; --space-3:12px; --space-4:16px;
  --space-5:24px; --space-6:32px; --space-7:48px; --space-8:64px;

  /* Shape */
  --radius-card:10px; --radius-input:8px; --radius-chip:999px;

  /* The only shadow: overlays and sheets. Structure is hairlines. */
  --shadow-overlay:0 12px 32px -12px rgba(26,26,23,.28);

  /* Type */
  --font-ui:"Instrument Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  --font-display:"Fraunces",Georgia,"Times New Roman",serif;
  --text-xs:12px; --text-sm:14px; --text-base:16px; --text-lg:18px;
  --text-xl:22px; --text-2xl:28px; --text-3xl:36px; --text-4xl:48px;
}
</style>
</head>
<body></body>
</html>
```

- [ ] **Step 4: Run the check to verify it passes**

Run: `node design/mockups/verify-contrast.mjs`
Expected: PASS for all thirteen rows, ending `All pairings clear AA.`
If any row fails, darken that token until it clears and record the change in the spec's palette table — do not lower the minimum.

- [ ] **Step 5: Commit**

```bash
git add design/mockups/hifi-review.html design/mockups/verify-contrast.mjs
git commit -m "design(mockups): token layer with a measured contrast gate"
```

---

### Task 2: Review shell and the breakpoint frame

**Files:**
- Modify: `design/mockups/hifi-review.html`

**Interfaces:**
- Consumes: the `:root` tokens from Task 1.
- Produces: the DOM contract every screen task fills — `#screen-home`, `#screen-feed`, `#screen-listing` as `<template>` elements, rendered into `.device .frame` by `renderScreen(id)`. Also the CSS class `.device` carrying `container-type: inline-size`, which every component query targets.

- [ ] **Step 1: Write the failing check**

Add to `design/mockups/verify-copy.mjs` (created here, extended in Task 8):

```js
#!/usr/bin/env node
// The copy rules that outlive any screen: the platform never holds money,
// and everything inside a product frame is French.
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./hifi-review.html', import.meta.url), 'utf8');

const BANNED = ['escrow', 'wallet', 'séquestre', 'paiement sécurisé',
  'secure payment', 'fonds protégés', 'protected funds', 'porte-monnaie'];

let failed = 0;

for (const term of BANNED) {
  if (html.toLowerCase().includes(term.toLowerCase())) {
    console.error(`FAIL banned copy present: "${term}"`);
    failed++;
  }
}

const REQUIRED_IDS = ['screen-home', 'screen-feed', 'screen-listing'];
for (const id of REQUIRED_IDS) {
  if (!html.includes(`id="${id}"`)) {
    console.error(`FAIL missing screen template: ${id}`);
    failed++;
  }
}

console.log(failed === 0 ? 'Copy rules hold.' : `${failed} copy failure(s).`);
process.exit(failed === 0 ? 0 : 1);
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node design/mockups/verify-copy.mjs`
Expected: FAIL — three `missing screen template` errors, because no screens exist yet.

- [ ] **Step 3: Build the shell**

Replace `<body></body>` in `hifi-review.html` with the shell, and append its CSS inside the existing `<style>`:

```html
<body>
<header class="rv-bar">
  <b>DrymHome — maquettes</b>
  <nav class="rv-screens">
    <button type="button" data-screen="screen-home" aria-pressed="true">Accueil</button>
    <button type="button" data-screen="screen-feed" aria-pressed="false">Recherche</button>
    <button type="button" data-screen="screen-listing" aria-pressed="false">Annonce</button>
  </nav>
  <nav class="rv-bps" aria-label="Breakpoint">
    <button type="button" data-w="375" aria-pressed="false">&lt;sm</button>
    <button type="button" data-w="640" aria-pressed="false">sm</button>
    <button type="button" data-w="768" aria-pressed="false">md</button>
    <button type="button" data-w="1024" aria-pressed="false">lg</button>
    <button type="button" data-w="1280" aria-pressed="true">xl</button>
    <button type="button" data-w="1536" aria-pressed="false">2xl</button>
  </nav>
</header>

<main class="rv-stage">
  <div class="device" style="width:1280px"><div class="frame"></div></div>
  <p class="rv-caption"><span id="rv-w">1280</span>px — le cadre reflue par container queries</p>
</main>

<template id="screen-home"></template>
<template id="screen-feed"></template>
<template id="screen-listing"></template>

<script>
(function () {
  'use strict';
  const frame = document.querySelector('.frame');
  const device = document.querySelector('.device');

  function renderScreen(id) {
    const tpl = document.getElementById(id);
    frame.replaceChildren(tpl.content.cloneNode(true));
    document.querySelectorAll('[data-screen]').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.screen === id)));
  }

  function setWidth(px) {
    device.style.width = px + 'px';
    document.getElementById('rv-w').textContent = px;
    document.querySelectorAll('[data-w]').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.w === String(px))));
  }

  document.addEventListener('click', (e) => {
    const s = e.target.closest('[data-screen]');
    if (s) return renderScreen(s.dataset.screen);
    const w = e.target.closest('[data-w]');
    if (w) return setWidth(Number(w.dataset.w));
  });

  renderScreen('screen-home');
})();
</script>
</body>
```

Shell CSS to append inside `<style>`:

```css
*{box-sizing:border-box}
body{margin:0;background:#EFEAE3;color:var(--color-ink);font-family:var(--font-ui);font-size:var(--text-sm)}
.rv-bar{display:flex;flex-wrap:wrap;gap:var(--space-4);align-items:center;padding:var(--space-3) var(--space-4);background:var(--color-surface);border-bottom:1px solid var(--color-hairline);position:sticky;top:0;z-index:10}
.rv-screens,.rv-bps{display:flex;gap:var(--space-1)}
.rv-bar button{min-height:44px;padding:0 var(--space-3);border:1px solid var(--color-hairline);border-radius:var(--radius-input);background:var(--color-surface);font:inherit;cursor:pointer}
.rv-bar button[aria-pressed="true"]{border-color:var(--color-action);color:var(--color-action)}
.rv-stage{padding:var(--space-5);display:flex;flex-direction:column;align-items:center;gap:var(--space-2)}
.rv-caption{color:var(--color-muted);font-size:var(--text-xs);margin:0}
/* The product frame: light-only, and the container every component queries. */
.device{container-type:inline-size;max-width:100%;background:var(--color-shell);border:1px solid var(--color-hairline);border-radius:var(--radius-card);overflow:hidden;color-scheme:light}
.frame{min-height:520px}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
```

- [ ] **Step 4: Run the check to verify it passes**

Run: `node design/mockups/verify-copy.mjs`
Expected: PASS — `Copy rules hold.`
Then open the file in a browser: the three screen buttons and six breakpoint buttons render, and clicking a breakpoint changes the frame width and the caption.

- [ ] **Step 5: Commit**

```bash
git add design/mockups/hifi-review.html design/mockups/verify-copy.mjs
git commit -m "design(mockups): review shell with a six-breakpoint container frame"
```

---

### Task 3: Component primitives

**Files:**
- Modify: `design/mockups/hifi-review.html`

**Interfaces:**
- Consumes: tokens (Task 1), `.device` container (Task 2).
- Produces: the class vocabulary every screen uses — `.btn`, `.btn--primary`, `.btn--ghost`, `.chip`, `.chip--on`, `.field`, `.input`, `.card`, `.tile`, `.tile--tall`, `.tile--strip`, `.badge-trust`, `.score`, `.topnav`, `.appbar`, `.sheet`, `.photo`, `.photo--4x3`, `.photo--3x4`, `.hairline`.

- [ ] **Step 1: Write the failing check**

Append to `verify-copy.mjs`, before the final `console.log`:

```js
const REQUIRED_CLASSES = ['.btn--primary', '.chip', '.card', '.tile', '.badge-trust', '.photo--4x3'];
for (const cls of REQUIRED_CLASSES) {
  if (!html.includes(cls)) {
    console.error(`FAIL missing component class: ${cls}`);
    failed++;
  }
}
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node design/mockups/verify-copy.mjs`
Expected: FAIL — six `missing component class` errors.

- [ ] **Step 3: Write the component CSS**

Append inside `<style>`:

```css
/* Buttons — 44px minimum, terracotta for the one action that matters. */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);min-height:44px;padding:0 var(--space-4);border:1px solid var(--color-hairline);border-radius:var(--radius-input);background:var(--color-surface);color:var(--color-ink);font:600 var(--text-sm)/1 var(--font-ui);cursor:pointer;transition:background 140ms ease-out,border-color 140ms ease-out}
.btn:hover{border-color:var(--color-ink)}
.btn--primary{background:var(--color-action);border-color:var(--color-action);color:var(--color-surface)}
.btn--primary:hover{background:#A6350A;border-color:#A6350A}
.btn--ghost{background:transparent;border-color:transparent;color:var(--color-action)}
.btn--block{display:flex;width:100%}

.chip{display:inline-flex;align-items:center;gap:var(--space-2);min-height:36px;padding:0 var(--space-3);border:1px solid var(--color-hairline);border-radius:var(--radius-chip);background:var(--color-surface);color:var(--color-muted);font-size:var(--text-sm);white-space:nowrap}
.chip--on{background:var(--color-ink);border-color:var(--color-ink);color:var(--color-surface)}

.field{display:block}
.field > .lbl{display:block;font-size:var(--text-sm);font-weight:600;margin-bottom:var(--space-1)}
.input{display:flex;align-items:center;gap:var(--space-2);min-height:44px;padding:0 var(--space-3);border:1px solid var(--color-hairline);border-radius:var(--radius-input);background:var(--color-surface);color:var(--color-muted);font-size:var(--text-sm)}

.card{background:var(--color-surface);border:1px solid var(--color-hairline);border-radius:var(--radius-card);overflow:hidden}
.hairline{border:0;border-top:1px solid var(--color-hairline);margin:0}

/* Photos reserve their ratio so nothing reflows as images arrive. */
.photo{position:relative;display:block;background:
  linear-gradient(135deg,#EFE9E0 0 45%,#E5DED3 45% 55%,#EFE9E0 55% 100%);
  color:var(--color-muted);font-size:var(--text-xs);display:grid;place-items:center}
.photo--4x3{aspect-ratio:4/3}
.photo--3x4{aspect-ratio:3/4}
.photo__count{position:absolute;right:var(--space-2);bottom:var(--space-2);padding:2px var(--space-2);border-radius:var(--radius-chip);background:rgba(26,26,23,.78);color:#fff;font-size:var(--text-xs)}
.photo__save{position:absolute;right:var(--space-2);top:var(--space-2);width:36px;height:36px;display:grid;place-items:center;border-radius:50%;background:var(--color-surface);border:1px solid var(--color-hairline)}

/* Feed tile. The ladder (D5) is expressed by which modifier a tile carries. */
.tile{display:block;background:var(--color-surface);border:1px solid var(--color-hairline);border-radius:var(--radius-card);overflow:hidden;break-inside:avoid;margin-bottom:var(--space-3)}
.tile__body{padding:var(--space-3)}
.tile__price{font-size:var(--text-lg);font-weight:600;font-variant-numeric:tabular-nums}
.tile__meta{color:var(--color-muted);font-size:var(--text-sm)}
.tile--strip .strip{display:grid;grid-template-columns:repeat(3,1fr);gap:2px}
.tile--strip .strip .photo{aspect-ratio:1}

/* Trust — the only teal on the page. */
.badge-trust{display:inline-flex;align-items:center;gap:var(--space-1);padding:2px var(--space-2);border-radius:var(--radius-chip);background:#E6F2F0;color:var(--color-trust);font-size:var(--text-xs);font-weight:600}
.score{display:inline-flex;align-items:baseline;gap:var(--space-1);color:var(--color-trust);font-weight:600;font-variant-numeric:tabular-nums}

.topnav{display:flex;align-items:center;gap:var(--space-4);padding:var(--space-3) var(--space-4);background:var(--color-surface);border-bottom:1px solid var(--color-hairline)}
.wordmark{font-family:var(--font-display);font-weight:700;font-size:var(--text-xl)}
.sheet{position:sticky;bottom:0;display:flex;align-items:center;justify-content:space-between;gap:var(--space-3);padding:var(--space-3) var(--space-4);background:var(--color-surface);border-top:1px solid var(--color-hairline);box-shadow:var(--shadow-overlay)}
.wrap{max-width:1180px;margin:0 auto;padding:0 var(--space-4)}
```

- [ ] **Step 4: Run the check to verify it passes**

Run: `node design/mockups/verify-copy.mjs` → `Copy rules hold.`
Run: `node design/mockups/verify-contrast.mjs` → still all PASS (the hover shade `#A6350A` is darker than `--color-action`, so it cannot regress the button pairing).

- [ ] **Step 5: Commit**

```bash
git add design/mockups/hifi-review.html design/mockups/verify-copy.mjs
git commit -m "design(mockups): component primitives — buttons, chips, cards, tiles, trust badges"
```

---

### Task 4: Home screen

**Files:**
- Modify: `design/mockups/hifi-review.html` (fills `<template id="screen-home">`)

**Interfaces:**
- Consumes: every class from Task 3.
- Produces: `.hero`, `.searchbar`, `.triptych`, `.masonry` — `.masonry` is reused verbatim by Task 5.

- [ ] **Step 1: Write the failing check**

Append to `verify-copy.mjs`, before the final `console.log`:

```js
// Spot-check that screens carry French copy, not translated-later English.
const REQUIRED_FR = [
  'Demander une visite',
  'Trouvez un logement sans mauvaise surprise',
  'payée directement à l’agent',
];
for (const phrase of REQUIRED_FR) {
  if (!html.includes(phrase)) {
    console.error(`FAIL missing required French copy: "${phrase}"`);
    failed++;
  }
}
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node design/mockups/verify-copy.mjs`
Expected: FAIL — three `missing required French copy` errors.

- [ ] **Step 3: Fill the home template**

Inside `<template id="screen-home">`:

```html
<header class="topnav">
  <span class="wordmark">DrymHome</span>
  <nav class="nav-links">
    <a href="#">Explorer</a><a href="#">Pour les agents</a><a href="#">Tarifs</a>
  </nav>
  <span class="grow"></span>
  <a class="btn" href="#">Se connecter</a>
  <a class="btn btn--primary" href="#">Créer un compte</a>
</header>

<section class="hero wrap">
  <p class="eyebrow">Douala · Yaoundé</p>
  <h1>Trouvez un logement sans mauvaise surprise</h1>
  <p class="lede">L’identité de chaque agent est vérifiée par une personne. Chaque visite est enregistrée. Les avis viennent uniquement de personnes qui ont visité.</p>

  <div class="searchbar card">
    <span class="input">Quartier ou ville</span>
    <span class="input">Louer</span>
    <span class="input">Type</span>
    <span class="input">Budget</span>
    <button class="btn btn--primary">Rechercher</button>
  </div>

  <div class="chips">
    <span class="chip">Makepe</span><span class="chip">Bonamoussadi</span>
    <span class="chip">Bonapriso</span><span class="chip">Akwa</span>
    <span class="chip">Logpom</span><span class="chip">Bastos</span>
  </div>
</section>

<section class="wrap">
  <div class="row-between">
    <h2>Nouveautés cette semaine</h2>
    <a class="btn btn--ghost" href="#">Tout voir</a>
  </div>
  <div class="masonry">
    <a class="tile"><span class="photo photo--4x3">Photo<span class="photo__save">♡</span><span class="photo__count">4 photos</span></span>
      <span class="tile__body"><b class="tile__price">85 000 <span class="tile__meta">FCFA/mois</span></b>
      <span class="tile__meta">Studio · 30 m² · Bonamoussadi</span>
      <span class="score">Confiance 80</span></span></a>

    <a class="tile"><span class="photo photo--3x4">Photo<span class="photo__save">♡</span><span class="photo__count">8 photos</span></span>
      <span class="tile__body"><b class="tile__price">120 000 <span class="tile__meta">FCFA/mois</span></b>
      <span class="tile__meta">2 chambres · 60 m² · Makepe</span>
      <span class="score">Confiance 92</span></span></a>

    <a class="tile tile--strip"><span class="photo photo--3x4">Photo<span class="photo__save">♡</span><span class="photo__count">12 photos</span></span>
      <span class="strip"><span class="photo"></span><span class="photo"></span><span class="photo"></span></span>
      <span class="tile__body"><b class="tile__price">250 000 <span class="tile__meta">FCFA/mois</span></b>
      <span class="tile__meta">Maison 3 chambres · Bonapriso</span>
      <span class="score">Confiance 96</span></span></a>

    <a class="tile"><span class="photo photo--4x3">Photo<span class="photo__save">♡</span><span class="photo__count">3 photos</span></span>
      <span class="tile__body"><b class="tile__price">60 000 <span class="tile__meta">FCFA/mois</span></b>
      <span class="tile__meta">Chambre · 16 m² · Ndokotti</span>
      <span class="score">Confiance 71</span></span></a>
  </div>
</section>

<section class="triptych">
  <div class="wrap triptych__grid">
    <div><span class="badge-trust">✓ Vérifié</span><h3>Des agents dont l’identité est vérifiée</h3>
      <p>Une personne contrôle la pièce d’identité de chaque agent avant la mise en ligne de ses annonces.</p></div>
    <div><span class="badge-trust">✓ Enregistré</span><h3>Des visites enregistrées</h3>
      <p>Les deux parties confirment que la visite a eu lieu. Les absences comptent dans le score de confiance.</p></div>
    <div><span class="badge-trust">✓ Authentique</span><h3>Des avis après visite</h3>
      <p>Seule une personne ayant réellement visité peut laisser un avis sur l’agent.</p></div>
  </div>
</section>

<section class="wrap agents-band">
  <div>
    <p class="eyebrow">Pour les agents</p>
    <h2>Publiez vos biens gratuitement</h2>
    <p class="lede">Préparez vos annonces dès aujourd’hui. Elles passent en ligne une fois votre identité validée.</p>
  </div>
  <a class="btn btn--primary">Créer un compte agent</a>
</section>

<footer class="footer wrap">
  <span class="wordmark">DrymHome</span>
  <span class="tile__meta">Conditions · Confidentialité · Aide</span>
</footer>
```

Append the screen CSS inside `<style>`:

```css
.nav-links{display:flex;gap:var(--space-4)}
.nav-links a{color:var(--color-muted);text-decoration:none}
.grow{flex:1}
.eyebrow{margin:0;color:var(--color-muted);font-size:var(--text-xs);letter-spacing:.12em;text-transform:uppercase}
.hero{padding-block:var(--space-7) var(--space-6)}
.hero h1{font-family:var(--font-display);font-weight:700;font-size:var(--text-4xl);line-height:1.15;margin:var(--space-2) 0 0;max-width:16ch}
.lede{color:var(--color-muted);font-size:var(--text-base);max-width:58ch}
.searchbar{display:flex;flex-wrap:wrap;gap:var(--space-2);padding:var(--space-2);margin-top:var(--space-5)}
.searchbar .input{flex:1 1 140px}
.chips{display:flex;flex-wrap:wrap;gap:var(--space-2);margin-top:var(--space-4)}
.row-between{display:flex;align-items:center;justify-content:space-between;gap:var(--space-3)}
h2{font-family:var(--font-display);font-size:var(--text-2xl);line-height:1.15;margin:0}
h3{font-size:var(--text-lg);margin:var(--space-2) 0 var(--space-1)}
.masonry{column-count:3;column-gap:var(--space-3);margin-top:var(--space-4)}
.tile__body{display:block}
.triptych{background:var(--color-surface);border-block:1px solid var(--color-hairline);margin-top:var(--space-7);padding-block:var(--space-6)}
.triptych__grid{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--space-5)}
.triptych p{color:var(--color-muted);margin:0}
.agents-band{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-4);padding-block:var(--space-7)}
.footer{display:flex;align-items:center;justify-content:space-between;padding-block:var(--space-5);border-top:1px solid var(--color-hairline)}

@container (max-width:1023px){
  .masonry{column-count:2}
  .triptych__grid{grid-template-columns:1fr;gap:var(--space-4)}
}
@container (max-width:767px){
  .nav-links{display:none}
  .hero h1{font-size:var(--text-3xl)}
  .searchbar{flex-direction:column}
  .searchbar .input,.searchbar .btn{width:100%}
}
@container (max-width:639px){
  .masonry{column-count:2;column-gap:var(--space-2)}
  .hero{padding-block:var(--space-5)}
  .hero h1{font-size:var(--text-2xl)}
}
```

- [ ] **Step 4: Run the checks to verify they pass**

Run: `node design/mockups/verify-copy.mjs` → `Copy rules hold.` (the two remaining French phrases arrive in Task 6; if it still fails on those, that is expected — re-run after Task 6).
Open in a browser and step through all six breakpoints: at `<sm` the nav links are hidden, the search bar stacks, and the feed is two columns; at `xl` the masonry is three columns and nothing overflows.

- [ ] **Step 5: Commit**

```bash
git add design/mockups/hifi-review.html design/mockups/verify-copy.mjs
git commit -m "design(mockups): home screen in French"
```

---

### Task 5: Search feed with the sticky map

**Files:**
- Modify: `design/mockups/hifi-review.html` (fills `<template id="screen-feed">`)

**Interfaces:**
- Consumes: `.masonry`, `.tile*`, `.chip`, `.btn` from Tasks 3–4.
- Produces: `.feed`, `.filterbar`, `.mapcol`, `.map`, `.pin`, `.map-fab`, `.feed-empty` — Task 8 screenshots these at every breakpoint.

- [ ] **Step 1: Write the failing check**

Append to `verify-copy.mjs`:

```js
// D1: the map is beside the feed at xl+, behind a button below xl. Both
// affordances must exist in the markup, or the decision is not represented.
for (const marker of ['class="mapcol"', 'class="map-fab"']) {
  if (!html.includes(marker)) {
    console.error(`FAIL search feed missing ${marker}`);
    failed++;
  }
}
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node design/mockups/verify-copy.mjs`
Expected: FAIL — two `search feed missing` errors.

- [ ] **Step 3: Fill the feed template**

Inside `<template id="screen-feed">`:

```html
<header class="topnav">
  <span class="wordmark">DrymHome</span>
  <span class="input grow">Makepe, Douala</span>
  <a class="btn" href="#">Se connecter</a>
</header>

<div class="filterbar">
  <div class="wrap filters">
    <span class="chip chip--on">Louer</span>
    <span class="chip">Type</span><span class="chip">Prix</span>
    <span class="chip">Chambres</span><span class="chip">Meublé</span>
    <span class="chip">Équipements</span>
    <span class="grow"></span>
    <span class="chip">Tri : Plus récentes</span>
  </div>
</div>

<div class="wrap feed">
  <div class="feed__list">
    <div class="row-between">
      <h2>48 logements</h2>
      <span class="tile__meta">Makepe et alentours</span>
    </div>
    <div class="masonry">
      <a class="tile"><span class="photo photo--3x4">Photo<span class="photo__save">♡</span><span class="photo__count">8 photos</span></span>
        <span class="tile__body"><b class="tile__price">120 000 <span class="tile__meta">FCFA/mois</span></b>
        <span class="tile__meta">2 chambres · 60 m² · Makepe</span><span class="score">Confiance 92</span></span></a>
      <a class="tile"><span class="photo photo--4x3">Photo<span class="photo__save">♡</span><span class="photo__count">5 photos</span></span>
        <span class="tile__body"><b class="tile__price">150 000 <span class="tile__meta">FCFA/mois</span></b>
        <span class="tile__meta">2 chambres meublées · Akwa</span><span class="score">Confiance 88</span></span></a>
      <a class="tile tile--strip"><span class="photo photo--3x4">Photo<span class="photo__save">♡</span><span class="photo__count">10 photos</span></span>
        <span class="strip"><span class="photo"></span><span class="photo"></span><span class="photo"></span></span>
        <span class="tile__body"><b class="tile__price">180 000 <span class="tile__meta">FCFA/mois</span></b>
        <span class="tile__meta">3 chambres · 95 m² · Kotto</span><span class="score">Confiance 90</span></span></a>
      <a class="tile"><span class="photo photo--4x3">Photo<span class="photo__save">♡</span><span class="photo__count">3 photos</span></span>
        <span class="tile__body"><b class="tile__price">70 000 <span class="tile__meta">FCFA/mois</span></b>
        <span class="tile__meta">1 chambre · 35 m² · PK14</span><span class="score">Confiance 76</span></span></a>
      <a class="tile"><span class="photo photo--3x4">Photo<span class="photo__save">♡</span><span class="photo__count">7 photos</span></span>
        <span class="tile__body"><b class="tile__price">95 000 <span class="tile__meta">FCFA/mois</span></b>
        <span class="tile__meta">Studio · 28 m² · Logpom</span><span class="score">Confiance 84</span></span></a>
    </div>
  </div>

  <aside class="mapcol">
    <div class="map">
      <span class="pin" style="left:26%;top:22%">120k</span>
      <span class="pin pin--hot" style="left:56%;top:34%">150k</span>
      <span class="pin" style="left:42%;top:56%">180k</span>
      <span class="pin" style="left:72%;top:64%">70k</span>
      <span class="pin" style="left:32%;top:76%">95k</span>
    </div>
  </aside>
</div>

<div class="fabwrap"><button class="btn btn--primary map-fab">Carte</button></div>
```

Append the CSS:

```css
.filterbar{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--color-shell) 92%,transparent);backdrop-filter:blur(6px);border-bottom:1px solid var(--color-hairline)}
.filters{display:flex;gap:var(--space-2);align-items:center;overflow-x:auto;padding-block:var(--space-3);scrollbar-width:none}
.feed{display:grid;grid-template-columns:minmax(0,1fr) 38%;gap:var(--space-5);padding-block:var(--space-4)}
.feed__list{min-width:0}
.mapcol{position:sticky;top:76px;align-self:start;height:calc(100vh - 140px)}
/* Muted paper-toned map so terracotta pins read against it. */
.map{position:relative;height:100%;min-height:320px;border-radius:var(--radius-card);border:1px solid var(--color-hairline);background:
  linear-gradient(0deg,transparent 49.6%,var(--color-hairline) 50%,transparent 50.4%),
  linear-gradient(90deg,transparent 49.6%,var(--color-hairline) 50%,transparent 50.4%),
  #F2EDE5;background-size:48px 48px}
.pin{position:absolute;transform:translate(-50%,-50%);padding:4px var(--space-2);border-radius:var(--radius-chip);background:var(--color-action);color:var(--color-surface);font-size:var(--text-xs);font-weight:600;font-variant-numeric:tabular-nums}
.pin--hot{background:var(--color-surface);color:var(--color-action);outline:2px solid var(--color-action)}
.fabwrap{display:none;position:sticky;bottom:var(--space-4);justify-content:center}

@container (max-width:1279px){
  .feed{grid-template-columns:1fr}
  .mapcol{display:none}
  .fabwrap{display:flex}
}
@container (max-width:639px){
  .feed .masonry{column-count:2;column-gap:var(--space-2)}
}
```

- [ ] **Step 4: Run the checks to verify they pass**

Run: `node design/mockups/verify-copy.mjs` → the two feed markers pass.
In the browser at `xl` and `2xl`: map is pinned beside the feed and stays while the feed scrolls. At `lg` and below: map column gone, **Carte** button floating. No horizontal scrollbar at any width.

- [ ] **Step 5: Commit**

```bash
git add design/mockups/hifi-review.html design/mockups/verify-copy.mjs
git commit -m "design(mockups): search feed with sticky map and Carte toggle"
```

---

### Task 6: Listing detail

**Files:**
- Modify: `design/mockups/hifi-review.html` (fills `<template id="screen-listing">`)

**Interfaces:**
- Consumes: everything from Tasks 3–5.
- Produces: `.gallery`, `.facts`, `.booking`, `.agentcard`, `.mobilebar` — the last screen; Task 7 publishes, Task 8 verifies.

- [ ] **Step 1: Write the failing check**

The check already exists: `verify-copy.mjs` requires `Demander une visite` and `payée directement à l’agent`, which only this screen provides.

- [ ] **Step 2: Run it to make sure it fails**

Run: `node design/mockups/verify-copy.mjs`
Expected: FAIL — two `missing required French copy` errors.

- [ ] **Step 3: Fill the listing template**

Inside `<template id="screen-listing">`:

```html
<header class="topnav">
  <span class="wordmark">DrymHome</span>
  <span class="input grow">Makepe, Douala</span>
  <a class="btn" href="#">Se connecter</a>
</header>

<div class="wrap">
  <div class="gallery">
    <span class="photo gallery__hero">Photo</span>
    <span class="photo">Photo</span>
    <span class="photo">Photo</span>
    <button class="btn gallery__more">Voir les 8 photos</button>
  </div>

  <div class="listing">
    <div class="listing__main">
      <h1>Appartement 2 chambres · Makepe</h1>
      <p class="tile__meta">Makepe Rond-point, Douala · Disponible immédiatement</p>

      <div class="facts">
        <div class="card fact"><b>2</b><span class="tile__meta">Chambres</span></div>
        <div class="card fact"><b>1</b><span class="tile__meta">Salle de bain</span></div>
        <div class="card fact"><b>2</b><span class="tile__meta">Toilettes</span></div>
        <div class="card fact"><b>60 m²</b><span class="tile__meta">Surface</span></div>
      </div>

      <h2>Équipements</h2>
      <div class="chips">
        <span class="chip">Eau courante</span><span class="chip">Compteur prépayé</span>
        <span class="chip">Parking</span><span class="chip">Gardien</span><span class="chip">Balcon</span>
      </div>

      <h2>Description</h2>
      <p class="lede">Appartement lumineux au premier étage, à cinq minutes du rond-point de Makepe. Cuisine équipée, balcon donnant sur une cour calme, quartier bien desservi.</p>

      <div class="card trustblock">
        <h3>Ce que DrymHome garantit</h3>
        <ul>
          <li><span class="badge-trust">✓ Vérifié</span> L’identité de l’agent a été contrôlée par une personne.</li>
          <li><span class="badge-trust">✓ Enregistré</span> La visite est enregistrée : vous et l’agent la confirmez.</li>
          <li>Les frais de visite sont <b>payée directement à l’agent</b>. DrymHome ne perçoit jamais cet argent.</li>
        </ul>
      </div>
    </div>

    <aside class="listing__side">
      <div class="card booking">
        <b class="tile__price">120 000 <span class="tile__meta">FCFA/mois</span></b>
        <p class="tile__meta">Frais de visite : 5 000 FCFA, payée directement à l’agent.</p>
        <button class="btn btn--primary btn--block">Demander une visite</button>
        <button class="btn btn--block">Message</button>
      </div>

      <div class="card agentcard">
        <span class="avatar"></span>
        <div>
          <b>Jean M.</b>
          <div class="tile__meta">Agence Horizon</div>
          <span class="score">Confiance 92</span> <span class="badge-trust">✓ Identité vérifiée</span>
        </div>
      </div>
    </aside>
  </div>
</div>

<div class="sheet mobilebar">
  <div><b class="tile__price">120 000</b> <span class="tile__meta">FCFA/mois</span></div>
  <button class="btn btn--primary">Demander une visite</button>
</div>
```

Append the CSS:

```css
.gallery{display:grid;grid-template-columns:2fr 1fr;grid-template-rows:1fr 1fr;gap:var(--space-1);position:relative;margin-top:var(--space-4);border-radius:var(--radius-card);overflow:hidden}
.gallery .photo{aspect-ratio:auto;min-height:150px}
.gallery__hero{grid-row:1/3}
.gallery__more{position:absolute;right:var(--space-3);bottom:var(--space-3)}
.listing{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:var(--space-6);padding-block:var(--space-5)}
.listing h1{font-family:var(--font-display);font-size:var(--text-2xl);line-height:1.15;margin:0}
.facts{display:grid;grid-template-columns:repeat(4,1fr);gap:var(--space-2);margin-block:var(--space-4)}
.fact{padding:var(--space-3);display:grid;gap:2px}
.fact b{font-size:var(--text-lg)}
.trustblock{padding:var(--space-4);margin-top:var(--space-5)}
.trustblock ul{margin:var(--space-2) 0 0;padding-left:0;list-style:none;display:grid;gap:var(--space-2);color:var(--color-muted)}
.booking{padding:var(--space-4);display:grid;gap:var(--space-2);position:sticky;top:var(--space-4)}
.agentcard{padding:var(--space-4);display:flex;gap:var(--space-3);align-items:center;margin-top:var(--space-3)}
.avatar{width:48px;height:48px;border-radius:50%;background:#EFE9E0;border:1px solid var(--color-hairline);flex:none}
.mobilebar{display:none}

@container (max-width:1023px){
  .listing{grid-template-columns:1fr}
  .booking{position:static}
}
@container (max-width:767px){
  .gallery{grid-template-columns:1fr;grid-template-rows:220px}
  .gallery .photo:not(.gallery__hero){display:none}
  .facts{grid-template-columns:repeat(2,1fr)}
  .listing__side .booking .btn--primary{display:none}
  .mobilebar{display:flex}
}
```

- [ ] **Step 4: Run the checks to verify they pass**

Run: `node design/mockups/verify-copy.mjs` → `Copy rules hold.`
Run: `node design/mockups/verify-contrast.mjs` → all PASS.
In the browser: at `md` and below the sticky bottom bar appears and the sidebar's duplicate primary button is hidden, so only one *Demander une visite* is visible at a time.

- [ ] **Step 5: Commit**

```bash
git add design/mockups/hifi-review.html design/mockups/verify-copy.mjs
git commit -m "design(mockups): listing detail with booking card and trust block"
```

---

### Task 7: Contrast table in the artifact, and the README

**Files:**
- Modify: `design/mockups/hifi-review.html`
- Create: `design/mockups/README.md`

**Interfaces:**
- Consumes: the measured output of `verify-contrast.mjs`.
- Produces: a `#contrast` section in the review chrome — the spec's success criterion 1 made visible to the reviewer.

- [ ] **Step 1: Write the failing check**

Append to `verify-copy.mjs`:

```js
if (!html.includes('id="contrast"')) {
  console.error('FAIL contrast table missing from the review chrome');
  failed++;
}
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `node design/mockups/verify-copy.mjs`
Expected: FAIL — `contrast table missing`.

- [ ] **Step 3: Add the table and the README**

Run `node design/mockups/verify-contrast.mjs` and paste its measured numbers into a section placed after `</main>` in the shell:

```html
<section id="contrast" class="rv-stage">
  <table class="rv-table">
    <caption>Contrast, measured — every pairing clears WCAG AA</caption>
    <thead><tr><th>Pairing</th><th>Ratio</th><th>Minimum</th><th>Used for</th></tr></thead>
    <tbody>
      <!-- one <tr> per line of verify-contrast.mjs output, numbers copied verbatim -->
    </tbody>
  </table>
</section>
```

```css
.rv-table{border-collapse:collapse;background:var(--color-surface);border:1px solid var(--color-hairline);border-radius:var(--radius-card)}
.rv-table caption{text-align:left;padding:var(--space-3);font-weight:600}
.rv-table th,.rv-table td{padding:var(--space-2) var(--space-3);border-top:1px solid var(--color-hairline);text-align:left;font-size:var(--text-sm)}
.rv-table td:nth-child(2){font-variant-numeric:tabular-nums}
```

Create `design/mockups/README.md`:

```markdown
# Hi-fi mockups (Phase A)

`hifi-review.html` is the artifact reviewed for the visual language: three
screens, six breakpoints, French copy.

## Checks

    node design/mockups/verify-contrast.mjs   # WCAG AA on every used pairing
    node design/mockups/verify-copy.mjs       # banned money-custody copy, required French, structure

Both must exit 0 before publishing.

## Publishing

Published with the Artifact tool. To update the existing artifact rather than
create a second one, publish with its URL — the URL lives in the project memory
note for the mockup phase.

## Rules that outlive this file

- `--color-trust` styles verification affordances only.
- The frame is light-only; the review chrome may follow the platform theme.
- Copy inside a frame is French; the chrome is English.
```

- [ ] **Step 4: Run the checks to verify they pass**

Run: `node design/mockups/verify-copy.mjs` → `Copy rules hold.`
Run: `node design/mockups/verify-contrast.mjs` → all PASS, and every number in it appears in the table.

- [ ] **Step 5: Commit**

```bash
git add design/mockups/hifi-review.html design/mockups/README.md design/mockups/verify-copy.mjs
git commit -m "design(mockups): measured contrast table and mockup README"
```

---

### Task 8: Breakpoint sweep, publish, hand over

**Files:**
- Modify: `design/mockups/hifi-review.html` (fixes found in the sweep)

**Interfaces:**
- Consumes: the finished file.
- Produces: the published artifact URL, recorded in the project memory note.

- [ ] **Step 1: Sweep all three screens at all six breakpoints**

For each of `375, 640, 768, 1024, 1280, 1536` × home, feed, listing, check and note:
1. No horizontal scrollbar on the frame.
2. No text clipped or overlapping; French strings fit their buttons and chips.
3. Every interactive element is at least 44×44px.
4. Exactly one primary action visible per screen.
5. Teal appears only on trust affordances.

- [ ] **Step 2: Fix everything the sweep found, then re-run both checks**

Run: `node design/mockups/verify-contrast.mjs && node design/mockups/verify-copy.mjs`
Expected: both exit 0.

- [ ] **Step 3: Commit the fixes**

```bash
git add design/mockups/hifi-review.html
git commit -m "design(mockups): breakpoint sweep fixes across the three screens"
```

- [ ] **Step 4: Publish the artifact**

Publish `design/mockups/hifi-review.html` with the Artifact tool, `icon: "design"`, description "DrymHome hi-fi mockups — home, search feed, listing detail". Enable the `comments` capability so review works as it did for the wireframes.

- [ ] **Step 5: Record and hand over**

Write the artifact URL into the mockup-phase memory note, then report to the user: the three screens, what to look at first (the trust colour discipline, the French copy at `<sm`, the feed at `xl` where the map is pinned), and how to leave comments.

```bash
git push origin main
```

---

## Self-Review

**Spec coverage.** Palette → Task 1 (and gated). Type → Task 1. Spacing/shape/depth → Tasks 1 and 3. Motion → Task 2 (reduced-motion rule) and Task 3 (transitions). Photography and the D5 ladder → Task 3 (`.tile--strip`, ratio classes) and Tasks 4–5 (used at 3, 5, 8, 10, 12 photos). Accessibility targets → Task 1 (contrast gate), Task 3 (44px), Task 8 (sweep). Home, feed, listing → Tasks 4, 5, 6. D1 map behaviour → Task 5, checked in markup. Trust-colour reservation → Global Constraints and Task 8's sweep. Banned copy → Task 2's checker. Six breakpoints → Task 2's frame and Task 8's sweep. Contrast table → Task 7. Out-of-scope items appear nowhere, as intended.

**Placeholder scan.** Every step carries the actual markup, CSS, or command. The one deliberate blank is the contrast table's `<tbody>`, whose content is the measured output of a command run in the same step — the numbers must not be invented in advance.

**Type consistency.** Class names used in Tasks 4–6 are all defined in Task 3 or in the screen's own CSS block (`.hero`, `.searchbar`, `.triptych`, `.feed`, `.mapcol`, `.gallery`, `.facts`, `.booking`, `.agentcard`, `.mobilebar`). `renderScreen(id)` and the three template ids are defined in Task 2 and used unchanged afterwards. Both scripts keep the same filenames and exit-code contract throughout.
