import { isReaderThemeId } from '../theme/readerThemes.ts'
import {
  isReadingRulerHandle,
  isReadingRulerMode,
  isTtsFollowMode,
  isTranslationPlacement,
  type PreferencesRecord,
  type TtsFollowMode,
} from '../types/preferences.ts'
import { clamp } from '../utils/text.ts'
import { db } from './db.ts'

/** Shared by Settings, AudioBar and rate normalization. */
export const speechRates = [0.5, 0.6, 0.75, 1, 1.25, 1.5] as const

export const defaultPreferences: PreferencesRecord = {
  id: 'app',
  theme: 'default',
  fontSize: 19,
  lineHeight: 1.65,
  speechRate: 1,
  // Empty = local English voice when available, otherwise online English TTS.
  voiceURI: '',
  translationPlacement: 'popup',
  readingRuler: 'off',
  readingRulerHandle: 'left',
  ttsFollowMode: 'full',
}

export function normalizePreferences(
  value: (Partial<PreferencesRecord> & { ttsHighlight?: boolean }) | undefined,
): PreferencesRecord {
  const speechRate = nearestSpeechRate(value?.speechRate ?? defaultPreferences.speechRate)
  return {
    id: 'app',
    theme: isReaderThemeId(value?.theme) ? value.theme : defaultPreferences.theme,
    fontSize: clamp(value?.fontSize ?? defaultPreferences.fontSize, 16, 28),
    lineHeight: clamp(value?.lineHeight ?? defaultPreferences.lineHeight, 1.4, 2),
    speechRate,
    voiceURI: typeof value?.voiceURI === 'string' ? value.voiceURI : '',
    translationPlacement: isTranslationPlacement(value?.translationPlacement)
      ? value.translationPlacement
      : defaultPreferences.translationPlacement,
    readingRuler: isReadingRulerMode(value?.readingRuler)
      ? value.readingRuler
      : defaultPreferences.readingRuler,
    readingRulerHandle: isReadingRulerHandle(value?.readingRulerHandle)
      ? value.readingRulerHandle
      : defaultPreferences.readingRulerHandle,
    ttsFollowMode: resolveTtsFollowMode(value),
  }
}

function resolveTtsFollowMode(
  value: (Partial<PreferencesRecord> & { ttsHighlight?: boolean }) | undefined,
): TtsFollowMode {
  if (isTtsFollowMode(value?.ttsFollowMode)) return value.ttsFollowMode
  // Migrate older boolean preference.
  if (value?.ttsHighlight === false) return 'off'
  if (value?.ttsHighlight === true) return 'full'
  return defaultPreferences.ttsFollowMode
}

export async function getPreferences(): Promise<PreferencesRecord> {
  const stored = await db.preferences.get('app')
  return normalizePreferences(stored)
}

export async function savePreferences(preferences: PreferencesRecord): Promise<void> {
  await db.preferences.put(normalizePreferences(preferences))
}

export function nearestSpeechRate(value: number): number {
  return speechRates.reduce((closest, rate) =>
    Math.abs(rate - value) < Math.abs(closest - value) ? rate : closest,
  )
}
