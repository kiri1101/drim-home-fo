#!/usr/bin/env node
// The publishing platform wraps a published file in its own
// <!doctype html><html><head>…</head><body>…</body></html> shell. The repo
// copy of hifi-review.html must stay a complete, standalone document (the
// verify scripts and reviewers opening it locally both depend on that), so
// this script derives the platform-ready fragment at build time instead of
// hand-maintaining two files.
//
// It strips only the six structural tags — <!doctype html>, <html …>,
// <head>, </head>, <body …>, </body>, </html> — and keeps everything else
// (title, fonts link, style, markup, script) exactly as written, in order.
// Re-running it always re-derives the fragment from the source file, so it
// is idempotent: the output only ever depends on hifi-review.html, never on
// a previous build.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const SRC = new URL('./hifi-review.html', import.meta.url);
const OUT_DIR = new URL('./dist/', import.meta.url);
const OUT = new URL('./dist/hifi-review.artifact.html', import.meta.url);

const STRUCTURAL_TAGS = [
  /<!doctype\s+html\s*>\s*/i,
  /<html[^>]*>\s*/i,
  /<head[^>]*>\s*/i,
  /\s*<\/head>\s*/i,
  /<body[^>]*>\s*/i,
  /\s*<\/body>\s*/i,
  /\s*<\/html>\s*/i,
];

const source = readFileSync(SRC, 'utf8');

let fragment = source;
for (const tag of STRUCTURAL_TAGS) {
  if (!tag.test(fragment)) {
    throw new Error(`Expected structural tag not found: ${tag}`);
  }
  fragment = fragment.replace(tag, '\n');
}
fragment = fragment.trim() + '\n';

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT, fragment, 'utf8');

const bytes = Buffer.byteLength(fragment, 'utf8');
console.log(`${OUT.pathname.replace(/^\/(?=[A-Za-z]:)/, '')} (${bytes} bytes)`);
