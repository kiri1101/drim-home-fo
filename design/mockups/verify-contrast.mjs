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
  // Derived surfaces. A token pairing is not what the eye sees when the
  // background is a colour-mix or a gradient stop, so measure those too.
  ['--color-trust', 'mix(--color-trust,--color-surface,12%)', 4.5, 'trust badge text on its own tint'],
  ['--color-muted', '#EAE4DB', 4.5, 'placeholder label on a photo'],
];

function tokens() {
  const html = readFileSync(HTML, 'utf8');
  // Only the FIRST :root used to be read, so a later block redefining a token
  // was invisible to this gate — it could report a ratio the page never renders.
  const blocks = [...html.matchAll(/:root\s*\{([\s\S]*?)\}/g)];
  if (blocks.length === 0) throw new Error('No :root token block found in hifi-review.html');
  if (blocks.length > 1) {
    throw new Error(`${blocks.length} :root blocks found; this gate measures one. Merge them.`);
  }
  const root = blocks[0];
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

/**
 * A pairing side is a token (--name), a literal (#rrggbb), or a CSS-style
 * mix(--a,--b,P%) matching what color-mix() paints.
 * @param {string} spec
 * @param {Record<string,string>} tok
 * @returns {string|null} six-digit hex, or null when a token is missing
 */
function resolve(spec, tok) {
  if (spec.startsWith('#')) { return spec; }
  const mix = /^mix\((--[\w-]+),\s*(--[\w-]+),\s*(\d+)%\)$/.exec(spec);
  if (mix) {
    const [a, b] = [resolve(mix[1], tok), resolve(mix[2], tok)];
    if (!a || !b) { return null; }
    const p = Number(mix[3]) / 100;
    const part = (h, i) => parseInt(h.replace('#', '').slice(i * 2, i * 2 + 2), 16);
    return '#' + [0, 1, 2]
      .map((i) => Math.round(part(a, i) * p + part(b, i) * (1 - p)).toString(16).padStart(2, '0'))
      .join('');
  }
  return tok[spec] ?? null;
}

for (const [fg, bg, min, where] of PAIRINGS) {
  const [fgHex, bgHex] = [resolve(fg, t), resolve(bg, t)];
  if (!fgHex || !bgHex) {
    console.error(`MISSING token: ${!fgHex ? fg : bg}`);
    failed++;
    continue;
  }
  const r = ratio(fgHex, bgHex);
  const ok = r >= min;
  if (!ok) failed++;
  rows.push(`${ok ? 'PASS' : 'FAIL'}  ${r.toFixed(2).padStart(5)}:1  (min ${min})  ${fg} on ${bg} — ${where}`);
}

console.log(rows.join('\n'));
console.log(failed === 0 ? '\nAll pairings clear AA.' : `\n${failed} pairing(s) below target.`);
process.exit(failed === 0 ? 0 : 1);
