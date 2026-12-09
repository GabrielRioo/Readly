export interface VocabularyLocation {
  sectionIndex: number
  startOffset: number
  length: number
}

export interface VocabularyRecord {
  id: string
  source: string
  translation: string
  bookId: string
  bookTitle: string
  createdAt: number
  sectionIndex?: number
  startOffset?: number
  length?: number
  /** English sentence around the saved term, for review context. */
  context?: string
  /** Portuguese rendering of that sentence. */
  contextTranslation?: string
  /** Sentence that follows the saved context, used when rechecking the translation. */
  contextAfter?: string
  /** Last time we tried to recover a missing sentence from the book. */
  contextLookupAt?: number
  /** SM-2 ease factor (default 2.5). */
  easeFactor?: number
  /** Current interval in days. */
  intervalDays?: number
  /** Successful reviews in a row. */
  repetitions?: number
  /** Next review due (epoch ms). */
  dueAt?: number
  /** Failed reviews count. */
  lapses?: number
  lastReviewedAt?: number
  /** Set when the reader already knows the word, so it leaves the flashcard deck. */
  knownAt?: number
}

export type FlashcardGrade = 'again' | 'hard' | 'good' | 'easy'

export interface TranslationCacheRecord {
  key: string
  translation: string
  meanings?: string[]
  sentenceTranslation?: string
  createdAt: number
}

export function hasVocabularyLocation(
  entry: VocabularyRecord,
): entry is VocabularyRecord & VocabularyLocation {
  return (
    typeof entry.sectionIndex === 'number' &&
    typeof entry.startOffset === 'number' &&
    typeof entry.length === 'number' &&
    entry.length > 0
  )
}
