import { describe, expect, it } from 'vitest'
import { fileProblem, fileSizeLabel, PHOTO_TYPES } from '../../app/utils/files'

const MB = 1024 * 1024
const file = (size: number, type = 'image/jpeg') => ({ size, type })

describe('a chosen file', () => {
  it('is taken up to the limit, and refused one byte above it', () => {
    expect(fileProblem(file(5 * MB), PHOTO_TYPES, 5)).toBeNull()
    expect(fileProblem(file(5 * MB + 1), PHOTO_TYPES, 5)).toBe('Ce fichier dépasse 5 Mo. Choisissez-en un plus léger.')
  })

  it('is refused when its format is not one we read, or when it is empty', () => {
    expect(fileProblem(file(1000, 'image/heic'), PHOTO_TYPES, 5)).toBe('Ce format n’est pas accepté. Choisissez un fichier JPG, PNG ou WebP.')
    expect(fileProblem(file(1000, ''), PHOTO_TYPES, 5)).toContain('Ce format')
    expect(fileProblem(file(0), PHOTO_TYPES, 5)).toBe('Ce fichier est vide.')
  })

  it('shows its size as people read it', () => {
    expect(fileSizeLabel(1.8 * MB)).toBe('1,8 Mo')
    expect(fileSizeLabel(300 * 1024)).toBe('300 Ko')
    expect(fileSizeLabel(10)).toBe('1 Ko')
  })
})
