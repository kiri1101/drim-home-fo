import type { RouteLocationRaw } from 'vue-router'

/** The filter sheet's groups; a chip opens the sheet scrolled to its own. */
export type FilterGroup = 'property_type' | 'price' | 'bedrooms' | 'amenities' | 'sort'

/** An empty-state alternative: what changes, how many results it gives, and where it goes. */
export interface Suggestion { label: string, count: number, to: RouteLocationRaw }
