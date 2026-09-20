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
  ['--color-border-control', '--color-surface', 3, 'input and control borders on cards'],
  ['--color-border-control', '--color-shell', 3, 'input and control borders on the page'],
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
