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

const REQUIRED_CLASSES = ['.btn--primary', '.chip', '.card', '.tile', '.badge-trust', '.photo--4x3'];
for (const cls of REQUIRED_CLASSES) {
  if (!html.includes(cls)) {
    console.error(`FAIL missing component class: ${cls}`);
    failed++;
  }
}

// Spot-check that screens carry French copy, not translated-later English.
const REQUIRED_FR = [
  'Demander une visite',
  'Trouvez un logement sans mauvaise surprise',
  "payée directement à l’agent",
];
for (const phrase of REQUIRED_FR) {
  if (!html.includes(phrase)) {
    console.error(`FAIL missing required French copy: "${phrase}"`);
    failed++;
  }
}

// D1: the map is beside the feed at xl+, behind a button below xl. Both
// affordances must exist in the markup, or the decision is not represented.
for (const marker of ['class="mapcol"', 'map-fab']) {
  if (!html.includes(marker)) {
    console.error(`FAIL search feed missing ${marker}`);
    failed++;
  }
}

console.log(failed === 0 ? 'Copy rules hold.' : `${failed} copy failure(s).`);
process.exit(failed === 0 ? 0 : 1);
