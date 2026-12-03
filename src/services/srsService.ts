import type { FlashcardGrade, VocabularyRecord } from '../types/vocabulary.ts'

const DAY_MS = 24 * 60 * 60 * 1000
const DEFAULT_EASE = 2.5
const MIN_EASE = 1.3

export interface SrsState {
  easeFactor: number
  intervalDays: number
  repetitions: number
  dueAt: number
  lapses: number
  lastReviewedAt: number
}

/** New cards are due immediately so they enter the first study session. */
export function initialSrsState(now = Date.now()): SrsState {
  return {
    easeFactor: DEFAULT_EASE,
    intervalDays: 0,
    repetitions: 0,
    dueAt: now,
    lapses: 0,
    lastReviewedAt: 0,
  }
}

export function readSrsState(entry: VocabularyRecord, now = Date.now()): SrsState {
  return {
    easeFactor: entry.easeFactor ?? DEFAULT_EASE,
    intervalDays: entry.intervalDays ?? 0,
    repetitions: entry.repetitions ?? 0,
    dueAt: entry.dueAt ?? entry.createdAt ?? now,
    lapses: entry.lapses ?? 0,
    lastReviewedAt: entry.lastReviewedAt ?? 0,
  }
}

export function isCardDue(entry: VocabularyRecord, now = Date.now()): boolean {
  return readSrsState(entry, now).dueAt <= now
}

/**
 * SM-2 inspired scheduling (Anki-style grades).
 * Learning cards use short steps; graduated cards grow by ease factor.
 */
export function scheduleAfterGrade(entry: VocabularyRecord, grade: FlashcardGrade, now = Date.now()): SrsState {
  const current = readSrsState(entry, now)
  let { easeFactor, intervalDays, repetitions, lapses } = current

  if (grade === 'again') {
    repetitions = 0
    lapses += 1
    easeFactor = Math.max(MIN_EASE, easeFactor - 0.2)
    intervalDays = 0
    return {
      easeFactor,
      intervalDays,
      repetitions,
      lapses,
      dueAt: now + 10 * 60 * 1000,
      lastReviewedAt: now,
    }
  }

  if (grade === 'hard') {
    easeFactor = Math.max(MIN_EASE, easeFactor - 0.15)
    if (repetitions === 0) {
      intervalDays = 0
      return {
        easeFactor,
        intervalDays,
        repetitions: 0,
        lapses,
        dueAt: now + 30 * 60 * 1000,
        lastReviewedAt: now,
      }
    }
    intervalDays = Math.max(1, Math.round(intervalDays * 1.2))
    repetitions += 1
  } else if (grade === 'good') {
    if (repetitions === 0) {
      repetitions = 1
      intervalDays = 1
    } else if (repetitions === 1) {
      repetitions = 2
      intervalDays = 3
    } else {
      repetitions += 1
      intervalDays = Math.max(1, Math.round(intervalDays * easeFactor))
    }
  } else {
    // easy
    easeFactor = easeFactor + 0.15
    if (repetitions === 0) {
      repetitions = 1
      intervalDays = 3
    } else if (repetitions === 1) {
      repetitions = 2
      intervalDays = 6
    } else {
      repetitions += 1
      intervalDays = Math.max(1, Math.round(intervalDays * easeFactor * 1.3))
    }
  }

  return {
    easeFactor,
    intervalDays,
    repetitions,
    lapses,
    dueAt: now + intervalDays * DAY_MS,
    lastReviewedAt: now,
  }
}

export function applySrsToEntry(entry: VocabularyRecord, srs: SrsState): VocabularyRecord {
  return {
    ...entry,
    easeFactor: srs.easeFactor,
    intervalDays: srs.intervalDays,
    repetitions: srs.repetitions,
    dueAt: srs.dueAt,
    lapses: srs.lapses,
    lastReviewedAt: srs.lastReviewedAt,
  }
}

export function formatDueLabel(dueAt: number, now = Date.now()): string {
  const delta = dueAt - now
  if (delta <= 0) return 'Agora'
  const minutes = Math.round(delta / 60_000)
  if (minutes < 60) return `em ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `em ${hours} h`
  const days = Math.round(hours / 24)
  return `em ${days} d`
}
