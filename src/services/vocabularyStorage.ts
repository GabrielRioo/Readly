import type { FlashcardGrade, VocabularyLocation, VocabularyRecord } from '../types/vocabulary.ts'
import { db } from './db.ts'
import { applySrsToEntry, initialSrsState, isCardDue, scheduleAfterGrade } from './srsService.ts'

export async function listVocabulary(): Promise<VocabularyRecord[]> {
  return db.vocabulary.orderBy('createdAt').reverse().toArray()
}

export async function getVocabularyEntry(id: string): Promise<VocabularyRecord | undefined> {
  return db.vocabulary.get(id)
}

export async function listVocabularyForBook(bookId: string): Promise<VocabularyRecord[]> {
  return db.vocabulary.where('bookId').equals(bookId).toArray()
}

export async function listVocabularyForSection(
  bookId: string,
  sectionIndex: number,
): Promise<VocabularyRecord[]> {
  const rows = await listVocabularyForBook(bookId)
  return rows.filter(
    (entry) =>
      entry.sectionIndex === sectionIndex &&
      typeof entry.startOffset === 'number' &&
      typeof entry.length === 'number' &&
      entry.length > 0,
  )
}

export async function findVocabularyEntry(
  bookId: string,
  source: string,
): Promise<VocabularyRecord | undefined> {
  const key = source.replace(/\s+/g, ' ').trim().toLowerCase()
  if (!key) return undefined
  const rows = await listVocabularyForBook(bookId)
  return rows.find((entry) => entry.source.toLowerCase() === key)
}

export async function saveVocabularyEntry(input: {
  source: string
  translation: string
  bookId: string
  bookTitle: string
  location?: VocabularyLocation
  context?: string
  contextTranslation?: string
}): Promise<VocabularyRecord> {
  const source = input.source.replace(/\s+/g, ' ').trim()
  const translation = input.translation.trim()
  if (!source || !translation) throw new Error('Nada para salvar.')

  const existing = await findVocabularyEntry(input.bookId, source)
  const location = input.location
  const context = normalizeOptionalText(input.context)
  const contextTranslation = normalizeOptionalText(input.contextTranslation)
  const srs = existing ? undefined : initialSrsState()

  if (existing) {
    const next: VocabularyRecord = {
      ...existing,
      source,
      translation,
      bookId: input.bookId,
      bookTitle: input.bookTitle,
      sectionIndex: location?.sectionIndex ?? existing.sectionIndex,
      startOffset: location?.startOffset ?? existing.startOffset,
      length: location?.length ?? existing.length,
      context: context ?? existing.context,
      contextTranslation: contextTranslation ?? existing.contextTranslation,
    }
    await db.vocabulary.put(next)
    return next
  }

  const created: VocabularyRecord = {
    id: crypto.randomUUID(),
    source,
    translation,
    bookId: input.bookId,
    bookTitle: input.bookTitle,
    createdAt: Date.now(),
    sectionIndex: location?.sectionIndex,
    startOffset: location?.startOffset,
    length: location?.length,
    context,
    contextTranslation,
    ...srs,
  }
  await db.vocabulary.add(created)
  return created
}

export async function updateVocabularyContext(
  id: string,
  context: string | undefined,
  contextTranslation: string | undefined,
): Promise<VocabularyRecord | undefined> {
  const entry = await db.vocabulary.get(id)
  if (!entry) return undefined
  const next: VocabularyRecord = {
    ...entry,
    context: normalizeOptionalText(context) ?? entry.context,
    contextTranslation: normalizeOptionalText(contextTranslation) ?? entry.contextTranslation,
  }
  if (next.context === entry.context && next.contextTranslation === entry.contextTranslation) {
    return undefined
  }
  await db.vocabulary.put(next)
  return next
}

export async function reviewVocabularyEntry(
  id: string,
  grade: FlashcardGrade,
): Promise<VocabularyRecord | undefined> {
  const entry = await db.vocabulary.get(id)
  if (!entry) return undefined
  const next = applySrsToEntry(entry, scheduleAfterGrade(entry, grade))
  await db.vocabulary.put(next)
  return next
}

export async function listDueFlashcards(now = Date.now()): Promise<VocabularyRecord[]> {
  const rows = await listVocabulary()
  return rows
    .filter((entry) => isCardDue(entry, now))
    .sort((a, b) => (a.dueAt ?? a.createdAt) - (b.dueAt ?? b.createdAt))
}

export async function deleteVocabularyEntry(id: string): Promise<void> {
  await db.vocabulary.delete(id)
}

function normalizeOptionalText(value: string | undefined): string | undefined {
  const normalized = value?.replace(/\s+/g, ' ').trim()
  return normalized || undefined
}
