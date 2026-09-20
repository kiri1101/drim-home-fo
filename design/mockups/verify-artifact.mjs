#!/usr/bin/env node
// The publish contract, as a gate. Task 9 existed only because nobody had
// encoded these rules anywhere: the source file is a standalone document, the
// PUBLISHED file must not be, and the platform's CSP silently drops any
// external resource outside a short allowlist — no error, just a page that
// renders without its fonts. Checking it by eye once per publish does not
// scale to the 31 screens still to come.
import { readFileSync } from 'node:fs';

// Importing the builder runs it, so the fragment under test is always freshly
// derived from the source rather than whatever happens to sit in dist/.
await import('./build-artifact.mjs');

const OUT = new URL('./dist/hifi-review.artifact.html', import.meta.url);
const html = readFileSync(OUT, 'utf8');
let failed = 0;

const fail = (msg) => { console.error(`FAIL ${msg}`); failed++; };

// 1. The platform supplies the skeleton. Shipping our own nests a second
//    document inside it.
for (const [pattern, what] of [
  [/<!doctype/i, '<!doctype>'],
  [/<html[\s>]/i, '<html>'],
  [/<head[\s>]/i, '<head>'],
  [/<body[\s>]/i, '<body>'],
]) {
  if (pattern.test(html)) { fail(`published fragment still carries ${what}`); }
}

// 2. Only the first 8KB is scanned for the title.
const head = html.slice(0, 8192);
const title = head.match(/<title>([^<]*)<\/title>/i);
if (!title) {
  fail('no <title> in the first 8KB — the artifact would be named after its filename');
} else if (/\s[—:-]\s/.test(title[1])) {
  fail(`title carries an explainer, which reads as generated filler: "${title[1]}"`);
}

// 3. Origins. The platform's CSP is wider than this (it also admits a few
//    script CDNs), but this page ships every script and style inline, so
//    anything beyond Google Fonts is a mistake rather than a choice. An origin
//    the CSP does drop fails silently at view time — no error, just a page
//    missing its fonts — which is why this is checked rather than remembered.
const ALLOWED_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);
for (const [, host] of html.matchAll(/https?:\/\/([^/"'\s)]+)/g)) {
  if (!ALLOWED_HOSTS.has(host)) {
    fail(`external origin not permitted here: ${host} (fonts only; everything else ships inline)`);
  }
}

// 4. Scripts and styles ship with the page.
if (/<script[^>]+src=/i.test(html)) { fail('external <script src> — inline it instead'); }

// 5. Hard platform limit.
const bytes = Buffer.byteLength(html, 'utf8');
if (bytes > 16 * 1024 * 1024) { fail(`rendered page is ${bytes} bytes, over the 16MB limit`); }

console.log(failed === 0
  ? `Publish contract holds (${bytes} bytes, title "${title?.[1]}").`
  : `${failed} publish-contract failure(s).`);
process.exit(failed === 0 ? 0 : 1);
