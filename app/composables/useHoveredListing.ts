/** The listing under the pointer or focus, shared between the feed and its map pins. */
export function useHoveredListing() {
  return useState<string | null>('hovered-listing', () => null)
}
