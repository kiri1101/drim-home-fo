# Hi-fi mockups (Phase A)

`hifi-review.html` is the artifact reviewed for the visual language: three
screens, six breakpoints, French copy.

## Checks

    node design/mockups/verify-contrast.mjs   # WCAG AA on every used pairing
    node design/mockups/verify-copy.mjs       # banned money-custody copy, required French, structure

Both must exit 0 before publishing.

## Publishing

Publish with the Artifact tool. To update the existing artifact rather than create a second one, pass its URL — the controller records that URL when it first publishes.

## Rules that outlive this file

- `--color-trust` styles verification affordances only.
- The frame is light-only; the review chrome may follow the platform theme.
- Copy inside a frame is French; the chrome is English.
- French elision uses the typographic apostrophe ’ (U+2019), never ASCII `'`. Edit with a UTF-8-aware tool; a shell one-liner on Windows drops the character silently.
