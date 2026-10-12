/**
 * Phase A decision D5: a tile's shape follows its photo count. Few photos get
 * the standard 4:3 frame; a well-photographed listing earns a tall frame, and
 * a thorough one a strip of extra photos.
 */
export type TileVariant = 'standard' | 'tall' | 'strip'

export function tileVariant(photoCount: number): TileVariant {
  if (photoCount >= 10) {
    return 'strip'
  }
  if (photoCount >= 6) {
    return 'tall'
  }
  return 'standard'
}
