# Hi-fi mockups (Phase A)

`hifi-review.html` is the artifact reviewed for the visual language: three
screens, six breakpoints, French copy.

## Checks

    node design/mockups/verify-contrast.mjs   # WCAG AA on every used pairing
    node design/mockups/verify-copy.mjs       # banned money-custody copy, required French, structure

Both must exit 0 before publishing.

## Publishing

**Published:** https://claude.ai/artifact/1ofPMexVhMvTrkrGJPJJpb

Record the source commit beside the version whenever you republish, so the
page under review and the branch can never drift apart unnoticed:

| version | source commit |
|---|---|
| v1 | `3448366` |
| v2 | `7678d62` |
| v3 | this commit |

Publish `dist/hifi-review.artifact.html`, not `hifi-review.html`. Build it with:

    node design/mockups/build-artifact.mjs

The platform supplies `<!doctype>`, `<html>`, `<head>` and `<body>`, so the built
file starts at the `<meta charset>` and carries the page's own `<title>` and
`<style>`; publishing the source file directly would nest a second document.

To update the artifact rather than create a second one, pass the URL above as
`url` from any conversation. Publishing without it creates a separate artifact.

## Rules that outlive this file

- `--color-trust` styles verification affordances only.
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
- Copy inside a frame is French; the chrome is English.
- French elision uses the typographic apostrophe ’ (U+2019), never ASCII `'`. Edit with a UTF-8-aware tool; a shell one-liner on Windows drops the character silently.
