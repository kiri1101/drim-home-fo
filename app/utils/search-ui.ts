import type { RouteLocationRaw } from 'vue-router'

/** The filter sheet's groups; a chip opens the sheet scrolled to its own. */
export type FilterGroup = 'property_type' | 'price' | 'bedrooms' | 'amenities' | 'sort'

/** An empty-state alternative: what changes, how many results it gives, and where it goes. */
export interface Suggestion { label: string, count: number, to: RouteLocationRaw }

/**
 * Picks the empty state's "looser search" alternatives: only those that give
 * results, the biggest gain first, at most `limit`. Equal counts keep their
 * input order, which is the order the relaxations are declared in.
 */
export function bestRelaxations(candidates: Suggestion[], limit = 2): Suggestion[] {
  return candidates
    .filter(candidate => candidate.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}
