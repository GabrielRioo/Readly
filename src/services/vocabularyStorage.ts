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

export async function findVocabularyEntryAtLocation(
  bookId: string,
  location: VocabularyLocation,
  source?: string,
): Promise<VocabularyRecord | undefined> {
  const rows = await listVocabularyForSection(bookId, location.sectionIndex)
  const normalized = source?.replace(/\s+/g, ' ').trim().toLowerCase()
  return rows.find((entry) => {
    if (entry.startOffset !== location.startOffset || entry.length !== location.length) return false
    if (!normalized) return true
    return entry.source.replace(/\s+/g, ' ').trim().toLowerCase() === normalized
  })
}

export async function findVocabularyEntryForSelection(
  bookId: string,
  source: string,
  location?: VocabularyLocation,
): Promise<VocabularyRecord | undefined> {
  if (location) {
    const atSpot = await findVocabularyEntryAtLocation(bookId, location)
    if (atSpot && atSpot.source.toLowerCase() === source.trim().toLowerCase()) return atSpot
  }
  return findVocabularyEntry(bookId, source)
}

export async function saveVocabularyEntry(input: {
  source: string
  translation: string
  bookId: string
  bookTitle: string
  location?: VocabularyLocation
  context?: string
  contextTranslation?: string
  contextAfter?: string
}): Promise<VocabularyRecord> {
  const source = input.source.replace(/\s+/g, ' ').trim()
  const translation = input.translation.trim()
  if (!source || !translation) throw new Error('Nada para salvar.')

  const existing = input.location
    ? await findVocabularyEntryAtLocation(input.bookId, input.location, source)
    : undefined
  const location = input.location
  const context = normalizeOptionalText(input.context)
  const contextTranslation = normalizeOptionalText(input.contextTranslation)
  const contextAfter = normalizeOptionalText(input.contextAfter)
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
      contextAfter: contextAfter ?? existing.contextAfter,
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
    contextAfter,
    ...srs,
  }
  await db.vocabulary.add(created)
  return created
}

export async function applyVocabularyContextBackfill(
  id: string,
  patch: {
    context?: string
    contextTranslation?: string
    sectionIndex?: number
    startOffset?: number
    length?: number
    contextLookupAt?: number
  },
): Promise<VocabularyRecord | undefined> {
  const entry = await db.vocabulary.get(id)
  if (!entry) return undefined
  const context = normalizeOptionalText(patch.context) ?? entry.context
  const contextTranslation = normalizeOptionalText(patch.contextTranslation) ?? entry.contextTranslation
  const next: VocabularyRecord = {
    ...entry,
    context,
    contextTranslation,
    sectionIndex: patch.sectionIndex ?? entry.sectionIndex,
    startOffset: patch.startOffset ?? entry.startOffset,
    length: patch.length ?? entry.length,
    contextLookupAt: patch.contextLookupAt ?? entry.contextLookupAt,
  }
  const unchanged =
    next.context === entry.context &&
    next.contextTranslation === entry.contextTranslation &&
    next.sectionIndex === entry.sectionIndex &&
    next.startOffset === entry.startOffset &&
    next.length === entry.length &&
    next.contextLookupAt === entry.contextLookupAt
  if (unchanged) return undefined
  await db.vocabulary.put(next)
  return next
}

export async function updateVocabularyContext(
  id: string,
  context: string | undefined,
  contextTranslation: string | undefined,
  contextAfter?: string,
): Promise<VocabularyRecord | undefined> {
  const entry = await db.vocabulary.get(id)
  if (!entry) return undefined
  const next: VocabularyRecord = {
    ...entry,
    context: normalizeOptionalText(context) ?? entry.context,
    contextTranslation: normalizeOptionalText(contextTranslation) ?? entry.contextTranslation,
    contextAfter: normalizeOptionalText(contextAfter) ?? entry.contextAfter,
  }
  if (
    next.context === entry.context &&
    next.contextTranslation === entry.contextTranslation &&
    next.contextAfter === entry.contextAfter
  ) {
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
    .filter((entry) => !entry.knownAt && isCardDue(entry, now))
    .sort((a, b) => (a.dueAt ?? a.createdAt) - (b.dueAt ?? b.createdAt))
}

/** Keeps the word in the vocabulary and drops it from flashcard review. */
export async function markVocabularyKnown(id: string): Promise<VocabularyRecord | undefined> {
  const entry = await db.vocabulary.get(id)
  if (!entry || entry.knownAt) return entry
  const next: VocabularyRecord = { ...entry, knownAt: Date.now() }
  await db.vocabulary.put(next)
  return next
}

/** Drops every word from flashcard review. Saved vocabulary stays. */
export async function retireAllFlashcards(): Promise<number> {
  const rows = await db.vocabulary.toArray()
  const now = Date.now()
  const pending = rows.filter((entry) => !entry.knownAt)
  if (pending.length === 0) return 0
  await db.vocabulary.bulkPut(pending.map((entry) => ({ ...entry, knownAt: now })))
  return pending.length
}

export async function deleteVocabularyEntry(id: string): Promise<void> {
  await db.vocabulary.delete(id)
}

export async function updateVocabularyTranslation(
  id: string,
  translation: string,
): Promise<VocabularyRecord | undefined> {
  const entry = await db.vocabulary.get(id)
  if (!entry) return undefined
  const next = translation.trim()
  if (!next || next === entry.translation) return undefined
  const updated: VocabularyRecord = { ...entry, translation: next }
  await db.vocabulary.put(updated)
  return updated
}

function normalizeOptionalText(value: string | undefined): string | undefined {
  const normalized = value?.replace(/\s+/g, ' ').trim()
  return normalized || undefined
}
