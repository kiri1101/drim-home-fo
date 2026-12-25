#!/usr/bin/env node
// The copy rules that outlive any screen: the platform never holds money,
// and everything inside a product frame is French.
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./hifi-review.html', import.meta.url), 'utf8');

// A denylist proves these terms are absent, not that the copy is clean — it is
// a tripwire for the phrasings that keep reappearing, not a proof of the
// Pure-SaaS posture. Read new copy; do not rely on this list alone.
const BANNED = ['escrow', 'wallet', 'séquestre', 'paiement sécurisé',
  'secure payment', 'fonds protégés', 'protected funds', 'porte-monnaie',
  'acompte', 'versement', 'paiement en ligne', 'remboursement garanti',
  'nous encaissons', 'caution en ligne',
  // Phase C2: the country is asked in the sign-up form, never confirmed after
  // the fact. The backend can't change it later, because it decides which
  // listings an account sees, so a confirm-afterwards step could save nothing.
  'Vous êtes bien au Cameroun'];

let failed = 0;

for (const term of BANNED) {
  if (html.toLowerCase().includes(term.toLowerCase())) {
    console.error(`FAIL banned copy present: "${term}"`);
    failed++;
  }
}

const REQUIRED_IDS = ['screen-home', 'screen-feed', 'screen-sale',
  'screen-filters', 'screen-empty', 'screen-listing',
  // Phase C2: signing in and up.
  'screen-connexion', 'screen-inscription', 'screen-inscription-agent',
  'screen-mdp-oublie', 'screen-nouveau-mdp',
  // Phase C2: the account, its landing pages and the form states.
  'screen-email-confirme', 'screen-email-modifie', 'screen-compte',
  'screen-compte-agent', 'screen-etats',
  // The app's mobile menu, open: signed out, and signed in (Phase C2).
  'screen-menu', 'screen-menu-compte',
  'screen-identite', 'screen-identite-etats', 'screen-agent', 'screen-bien',
  'screen-annonce-agent', 'screen-mes-annonces', 'screen-republier', 'screen-agent-etats'];
for (const id of REQUIRED_IDS) {
  if (!html.includes(`id="${id}"`)) {
    console.error(`FAIL missing screen template: ${id}`);
    failed++;
  }
}

// These must appear in the MARKUP. Written as '.btn--primary' this check was
// satisfied by the stylesheet alone: it passed on a page whose templates held
// no tiles, cards, chips, badges or primary buttons at all. Collect the class
// tokens the markup actually carries and look for exact members — no
// constructed regex, so there is no escaping to get subtly wrong.
const MARKUP_CLASSES = new Set(
  [...html.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].trim().split(/\s+/)),
);

const REQUIRED_CLASSES = ['btn--primary', 'chip', 'card', 'tile', 'badge-trust', 'photo--4x3',
  'segmented', 'filters__sheet', 'filtersheet', 'empty'];
for (const cls of REQUIRED_CLASSES) {
  if (!MARKUP_CLASSES.has(cls)) {
    console.error(`FAIL component class absent from markup: ${cls}`);
    failed++;
  }
}

// Spot-check that screens carry French copy, not translated-later English.
const REQUIRED_FR = [
  'Demander une visite',
  'Trouvez un logement sans mauvaise surprise',
  "payés directement à l’agent",
  // Renting and buying are both first-class: an agent may list either.
  'Acheter',
  // The empty state is a designed screen, not a blank column.
  'Aucun logement ne correspond',
  // Phase C2. Agents name the agency they work under even alone (drim-home#222),
  // pick neighbourhoods with a way out when theirs is missing (drim-home#167),
  // and "forgot password" never says whether the address has an account.
  'Mot de passe oublié',
  'Je suis agent',
  'Mon quartier n’est pas dans la liste',
  'le nom sous lequel vous exercez, même seul',
  'Si un compte existe pour cette adresse',
  // The unconfirmed account: its banner (the second phrase only appears in the
  // banner, so deleting the banner fails this check), signing out everywhere,
  // the agent's review status, and how long a rate limit lasts.
  'Confirmez votre adresse e-mail',
  'Ce n’est pas la bonne adresse',
  'Se déconnecter partout',
  'En attente de vérification',
  'Réessayez dans',
  'Le visiteur vous les paie directement',
  'Vos documents ne sont jamais publiés',
  'Choisissez ce qui revient en ligne',
];
// Case-insensitive: a phrase may open a sentence in one screen and sit
// mid-sentence in another, and the check is about the words, not the capital.
const lowerHtml = html.toLowerCase();
for (const phrase of REQUIRED_FR) {
  if (!lowerHtml.includes(phrase.toLowerCase())) {
    console.error(`FAIL missing required French copy: "${phrase}"`);
    failed++;
  }
}

// D1: the map is beside the feed at xl+, behind a button below xl. Both
// affordances must exist in the MARKUP — a bare substring would also match
// a stylesheet rule or a comment, and prove nothing.
const MARKUP_MARKERS = [
  [/class="[^"]*\bmapcol\b[^"]*"/, 'sticky map column'],
  [/class="[^"]*\bmap-fab\b[^"]*"/, 'floating Carte button'],
];
for (const [pattern, what] of MARKUP_MARKERS) {
  if (!pattern.test(html)) {
    console.error(`FAIL search feed missing ${what} (${pattern})`);
    failed++;
  }
}

// A sale is priced absolutely; only a rental is priced per month. The tile and
// price components are shared, so the only thing stopping "45 000 000 FCFA/mois"
// from shipping is a check that the sale screen never says "mois".
const saleScreen = html.match(/<template id="screen-sale">([\s\S]*?)<\/template>/);
if (!saleScreen) {
  console.error('FAIL no screen-sale template to check pricing against');
  failed++;
} else if (/mois/i.test(saleScreen[1])) {
  console.error('FAIL sale screen prices something per month — a sale price is absolute');
  failed++;
}

// The app's top bar always offers the menu button (NavMenu: a PrimeVue Drawer
// opened by pi-bars) wherever its links are hidden: below md on pages with
// links, at every width on pages without. The approved Phase A mockups left it
// out and the app added it, so every top bar in a frame must now carry it.
for (const [, id, frame] of html.matchAll(/<template id="([^"]+)">([\s\S]*?)<\/template>/g)) {
  if (/<header class="topnav[\s"]/.test(frame) && !/class="navbtn[\s"]/.test(frame)) {
    console.error(`FAIL top bar without the menu button: ${id}`);
    failed++;
  }
}

// One call to action in the top bar: "Se connecter", which leads to the sign-in
// page (user, 2026-10-19). Sign-up is reached from there, never offered beside it.
for (const [, id, frame] of html.matchAll(/<template id="([^"]+)">([\s\S]*?)<\/template>/g)) {
  const bar = frame.match(/<header class="topnav[^"]*">([\s\S]*?)<\/header>/);
  if (!bar) continue;
  const ctas = [...bar[1].matchAll(/<a class="btn[^"]*"[^>]*>([^<]*)<\/a>/g)].map((m) => m[1].trim());
  if (ctas.length > 1 || ctas.some((label) => label !== 'Se connecter')) {
    console.error(`FAIL top bar offers more than "Se connecter": ${id} (${ctas.join(', ')})`);
    failed++;
  }
}

if (!html.includes('id="contrast"')) {
  console.error('FAIL contrast table missing from the review chrome');
  failed++;
}

// Third time this slipped through by hand: French elision inside a product
// frame must use ' (U+2019). The chrome outside the templates may use ASCII.
for (const [, frame] of html.matchAll(/<template[^>]*>([\s\S]*?)<\/template>/g)) {
  const bad = frame.match(/[A-Za-zÀ-ÿ]'[A-Za-zÀ-ÿ]/g);
  if (bad) {
    console.error(`FAIL ASCII apostrophe in French copy: ${[...new Set(bad)].join(', ')}`);
    failed++;
  }
}

console.log(failed === 0 ? 'Copy tripwires clear.' : `${failed} copy failure(s).`);
process.exit(failed === 0 ? 0 : 1);
