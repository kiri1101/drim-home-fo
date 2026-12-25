import type { LocationNode } from '#shared/types/api'

export function foldName(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ')
}

function startsAWord(name: string, typed: string): boolean {
  const wanted = foldName(typed)
  return wanted !== '' && ` ${foldName(name)}`.includes(` ${wanted}`)
}

export function matchingAlias(node: LocationNode, typed: string): string | undefined {
  return node.aliases?.find(alias => startsAWord(alias, typed))
}

export function neighbourhoodMatches(node: LocationNode, typed: string): boolean {
  return startsAWord(node.name, typed) || matchingAlias(node, typed) !== undefined
}
