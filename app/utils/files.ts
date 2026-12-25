import { formatAmount } from '../../shared/utils/format'

const FORMATS = new Map([['image/jpeg', 'JPG'], ['image/png', 'PNG'], ['image/webp', 'WebP'], ['application/pdf', 'PDF']])

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const DOCUMENT_TYPES = ['image/jpeg', 'image/png', 'application/pdf']
export const PORTRAIT_TYPES = ['image/jpeg', 'image/png']

const KB = 1024
const MB = KB * KB
const oneDecimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })

export function fileProblem(file: Pick<File, 'size' | 'type'>, types: readonly string[], maxMb: number): string | null {
  if (!types.includes(file.type)) {
    const names = types.map(type => FORMATS.get(type) ?? type)
    return `Ce format n’est pas accepté. Choisissez un fichier ${names.slice(0, -1).join(', ')} ou ${names.at(-1)}.`
  }
  if (file.size === 0) {
    return 'Ce fichier est vide.'
  }
  return file.size > maxMb * MB ? `Ce fichier dépasse ${maxMb} Mo. Choisissez-en un plus léger.` : null
}

export function fileSizeLabel(bytes: number): string {
  return bytes >= MB ? `${oneDecimal.format(bytes / MB)} Mo` : `${formatAmount(Math.max(1, Math.round(bytes / KB)))} Ko`
}
