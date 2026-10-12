/**
 * The copy tripwires shared by the static source check (`test/unit/copy.test.ts`)
 * and the rendered-page gates (`test/browser/gates.spec.ts`). The platform never
 * touches transactional money, so none of this vocabulary may appear in the app.
 * `design/mockups/verify-copy.mjs` keeps its own list: it belongs to the design archive.
 */
export const BANNED: readonly string[] = [
  'escrow', 'wallet', 'séquestre', 'paiement sécurisé', 'secure payment', 'fonds protégés', 'protected funds',
  'porte-monnaie', 'acompte', 'versement', 'paiement en ligne', 'remboursement garanti', 'nous encaissons', 'caution en ligne',
]

/** A letter, an ASCII apostrophe, a letter: French copy must use the typographic ’. */
export const ASCII_APOSTROPHE = /[A-Za-zÀ-ÿ]'[A-Za-zÀ-ÿ]/g
