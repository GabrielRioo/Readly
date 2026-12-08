import Dexie, { type EntityTable } from 'dexie'
import type { BookRecord } from '../types/book.ts'
import type { PreferencesRecord } from '../types/preferences.ts'
import type { ReadingDayRecord, ReadingProtectionRecord } from '../types/readingActivity.ts'
import type { TranslationCacheRecord, VocabularyRecord } from '../types/vocabulary.ts'

class ReaderDatabase extends Dexie {
  books!: EntityTable<BookRecord, 'id'>
  preferences!: EntityTable<PreferencesRecord, 'id'>
  vocabulary!: EntityTable<VocabularyRecord, 'id'>
  translations!: EntityTable<TranslationCacheRecord, 'key'>
  readingDays!: EntityTable<ReadingDayRecord, 'id'>
  readingProtections!: EntityTable<ReadingProtectionRecord, 'id'>

  constructor() {
    super('leitor-ingles')
    this.version(1).stores({
      books: 'id, addedAt, title',
      preferences: 'id',
      vocabulary: 'id, createdAt, source',
      translations: 'key',
    })
    this.version(2).stores({
      books: 'id, addedAt, title',
      preferences: 'id',
      vocabulary: 'id, createdAt, source, bookId',
      translations: 'key',
    })
    this.version(3).stores({
      books: 'id, addedAt, title',
      preferences: 'id',
      vocabulary: 'id, createdAt, source, bookId',
      translations: 'key',
      readingDays: 'id',
    })
    this.version(4).stores({
      books: 'id, addedAt, title',
      preferences: 'id',
      vocabulary: 'id, createdAt, source, bookId',
      translations: 'key',
      readingDays: 'id',
      readingProtections: 'id',
    })
  }
}

export const db = new ReaderDatabase()
