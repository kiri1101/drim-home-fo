# Hi-fi mockups (Phase A)

`hifi-review.html` is the artifact reviewed for the visual language: three
screens, six breakpoints, French copy.

## Checks

    node design/mockups/verify-contrast.mjs   # WCAG AA on every used pairing
    node design/mockups/verify-copy.mjs       # banned money-custody copy, required French, structure

Both must exit 0 before publishing.

## Publishing

**Published:** https://claude.ai/artifact/1ofPMexVhMvTrkrGJPJJpb (v1, 2026-09-20)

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
- Copy inside a frame is French; the chrome is English.
- French elision uses the typographic apostrophe ’ (U+2019), never ASCII `'`. Edit with a UTF-8-aware tool; a shell one-liner on Windows drops the character silently.
