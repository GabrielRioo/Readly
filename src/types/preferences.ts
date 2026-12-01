import type { ReaderThemeId } from '../theme/readerThemes.ts'

export type TranslationPlacement = 'popup' | 'top' | 'bottom'

export interface PreferencesRecord {
  id: 'app'
  theme: ReaderThemeId
  fontSize: number
  lineHeight: number
  speechRate: number
  voiceURI: string
  translationPlacement: TranslationPlacement
}

export const translationPlacements: TranslationPlacement[] = ['popup', 'top', 'bottom']

export function isTranslationPlacement(value: unknown): value is TranslationPlacement {
  return value === 'popup' || value === 'top' || value === 'bottom'
}
