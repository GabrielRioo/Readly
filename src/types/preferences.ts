import type { ReaderThemeId } from '../theme/readerThemes.ts'

export type TranslationPlacement = 'popup' | 'top' | 'bottom'

/** Whole-page translation while reading. */
export type PageTranslationMode = 'off' | 'replace' | 'inline'

/** Reading guide: off, draggable bar, or focus band that dims the rest. */
export type ReadingRulerMode = 'off' | 'bar' | 'focus'

/** Where the ruler drag control sits — or none to drag the band itself. */
export type ReadingRulerHandle = 'left' | 'right' | 'none'

export interface PreferencesRecord {
  id: 'app'
  theme: ReaderThemeId
  fontSize: number
  lineHeight: number
  speechRate: number
  voiceURI: string
  translationPlacement: TranslationPlacement
  readingRuler: ReadingRulerMode
  readingRulerHandle: ReadingRulerHandle
  /** How narration paints the text while reading aloud. */
  ttsFollowMode: TtsFollowMode
  /** 0 = no overlay; 100 = strongest dimming (like lowering screen brightness). */
  readingBrightness: number
  pageTranslationMode: PageTranslationMode
  /** Daily reading target in minutes. Fills the home progress bar. */
  readingGoalMinutes: number
}

export const readingGoalMinuteOptions = [10, 15, 20, 30, 45, 60, 90, 120, 180] as const

export const pageTranslationModes: PageTranslationMode[] = ['off', 'replace', 'inline']

/** off = none, full = progressive karaoke, line = only the current visual line. */
export type TtsFollowMode = 'off' | 'full' | 'line'

export const translationPlacements: TranslationPlacement[] = ['popup', 'top', 'bottom']

export const readingRulerModes: ReadingRulerMode[] = ['off', 'bar', 'focus']

export const readingRulerHandles: ReadingRulerHandle[] = ['left', 'right', 'none']

export const ttsFollowModes: TtsFollowMode[] = ['off', 'full', 'line']

export function isTranslationPlacement(value: unknown): value is TranslationPlacement {
  return value === 'popup' || value === 'top' || value === 'bottom'
}

export function isReadingRulerMode(value: unknown): value is ReadingRulerMode {
  return value === 'off' || value === 'bar' || value === 'focus'
}

export function isReadingRulerHandle(value: unknown): value is ReadingRulerHandle {
  return value === 'left' || value === 'right' || value === 'none'
}

export function formatReadingGoal(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (rest === 0) return hours === 1 ? '1 h' : `${hours} h`
  return `${hours} h ${rest} min`
}

export function nearestReadingGoal(minutes: number): number {
  return readingGoalMinuteOptions.reduce((closest, option) =>
    Math.abs(option - minutes) < Math.abs(closest - minutes) ? option : closest,
  )
}

export function isTtsFollowMode(value: unknown): value is TtsFollowMode {
  return value === 'off' || value === 'full' || value === 'line'
}

export function isPageTranslationMode(value: unknown): value is PageTranslationMode {
  return value === 'off' || value === 'replace' || value === 'inline'
}
