import type { BookRecord, ReaderSection } from '../types/book.ts'
import type { VocabularyRecord } from '../types/vocabulary.ts'
import { hasVocabularyLocation } from '../types/vocabulary.ts'
import { readerPlainText, sentenceAroundOffsets } from '../utils/readerDom.ts'
import { plainTextToHtml } from '../utils/text.ts'
import { getBook } from './bookStorage.ts'
import { loadEpubSection, parseEpub, type ParsedEpub } from './epubService.ts'
import { loadPdfSection, openPdf } from './pdfService.ts'
import { textToParagraphs, readTxt } from './txtService.ts'
import { translateLongText, translateToPortuguese } from './translationService.ts'
import { applyVocabularyContextBackfill, listVocabulary } from './vocabularyStorage.ts'

let running: Promise<VocabularyRecord[]> | null = null

/** Fills sentence context on cards saved before that field existed. */
export function backfillVocabularyContext(): Promise<VocabularyRecord[]> {
  if (!running) {
    running = runBackfill().finally(() => {
      running = null
    })
  }
  return running
}

async function runBackfill(): Promise<VocabularyRecord[]> {
  const rows = await listVocabulary()
  const pending = rows.filter(needsContext)
  if (pending.length === 0) return []

  const updated: VocabularyRecord[] = []
  const byBook = new Map<string, VocabularyRecord[]>()
  for (const entry of pending) {
    const group = byBook.get(entry.bookId) ?? []
    group.push(entry)
    byBook.set(entry.bookId, group)
  }

  for (const [bookId, entries] of byBook) {
    const book = await getBook(bookId)
    if (!book) {
      for (const entry of entries) {
        const marked = await applyVocabularyContextBackfill(entry.id, { contextLookupAt: Date.now() })
        if (marked) updated.push(marked)
      }
      continue
    }
    updated.push(...(await backfillBook(book, entries)))
  }

  return updated
}

function needsContext(entry: VocabularyRecord): boolean {
  if (entry.context && entry.contextTranslation) return false
  if (entry.context && !entry.contextTranslation) return true
  return !entry.contextLookupAt
}

async function backfillBook(book: BookRecord, entries: VocabularyRecord[]): Promise<VocabularyRecord[]> {
  const updated: VocabularyRecord[] = []
  await withSections(book, async (loadSection, sectionCount) => {
    const cache = new Map<number, HTMLElement>()
    const loadRoot = async (index: number) => {
      const cached = cache.get(index)
      if (cached) return cached
      const section = await loadSection(index)
      const root = document.createElement('div')
      root.innerHTML = section.html
      cache.set(index, root)
      return root
    }

    const unresolved: VocabularyRecord[] = []
    for (const entry of entries) {
      if (entry.context && !entry.contextTranslation) {
        const saved = await saveContext(entry, entry.context, entry.sectionIndex, entry.startOffset, entry.length)
        if (saved) updated.push(saved)
        continue
      }
      if (hasVocabularyLocation(entry)) {
        const root = await loadRoot(entry.sectionIndex)
        const sentence = sentenceAroundOffsets(root, entry.startOffset, entry.length)
        if (sentence) {
          const saved = await saveContext(entry, sentence, entry.sectionIndex, entry.startOffset, entry.length)
          if (saved) updated.push(saved)
          continue
        }
      }
      unresolved.push(entry)
    }

    for (const entry of unresolved) {
      const found = await findTermInBook(entry.source, sectionCount, loadRoot)
      if (!found) {
        const marked = await applyVocabularyContextBackfill(entry.id, { contextLookupAt: Date.now() })
        if (marked) updated.push(marked)
        continue
      }
      const saved = await saveContext(entry, found.sentence, found.sectionIndex, found.startOffset, found.length)
      if (saved) updated.push(saved)
    }
  })
  return updated
}

async function saveContext(
  entry: VocabularyRecord,
  sentence: string,
  sectionIndex: number | undefined,
  startOffset: number | undefined,
  length: number | undefined,
): Promise<VocabularyRecord | undefined> {
  let contextTranslation = entry.contextTranslation
  if (!contextTranslation) {
    try {
      contextTranslation = await translateSentence(sentence)
    } catch {
      contextTranslation = undefined
    }
  }
  return applyVocabularyContextBackfill(entry.id, {
    context: sentence,
    contextTranslation,
    sectionIndex,
    startOffset,
    length,
    contextLookupAt: contextTranslation ? Date.now() : undefined,
  })
}

async function translateSentence(sentence: string): Promise<string> {
  if (sentence.length > 450) return translateLongText(sentence)
  const result = await translateToPortuguese(sentence)
  return result.translation
}

async function findTermInBook(
  term: string,
  sectionCount: number,
  loadRoot: (index: number) => Promise<HTMLElement>,
): Promise<{ sentence: string; sectionIndex: number; startOffset: number; length: number } | null> {
  const needle = term.replace(/\s+/g, ' ').trim()
  if (!needle) return null
  for (let index = 0; index < sectionCount; index += 1) {
    const root = await loadRoot(index)
    const plain = readerPlainText(root)
    const located = locateTerm(plain, needle)
    if (!located) continue
    const sentence = sentenceAroundOffsets(root, located.start, located.length)
    if (!sentence) continue
    return { sentence, sectionIndex: index, startOffset: located.start, length: located.length }
  }
  return null
}

function locateTerm(plain: string, term: string): { start: number; length: number } | null {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  const match = new RegExp(`(^|[^A-Za-z\\u00C0-\\u024F])(${escaped})(?=[^A-Za-z\\u00C0-\\u024F]|$)`, 'i').exec(plain)
  if (!match || match[2] === undefined) return null
  const start = match.index + match[1].length
  return { start, length: match[2].length }
}

async function withSections(
  book: BookRecord,
  run: (loadSection: (index: number) => Promise<ReaderSection>, sectionCount: number) => Promise<void>,
): Promise<void> {
  if (book.format === 'txt') {
    const text = textToParagraphs(await readTxt(book.blob))
    const section = sectionFromText(0, book.title || 'Texto', text)
    await run(async () => section, 1)
    return
  }

  if (book.format === 'pdf') {
    const pdf = await openPdf(await book.blob.arrayBuffer())
    try {
      await run((index) => loadPdfSection(pdf, clampIndex(index, pdf.numPages)), pdf.numPages)
    } finally {
      await pdf.loadingTask.destroy()
    }
    return
  }

  const parsed = await parseEpub(await book.blob.arrayBuffer())
  try {
    await run(
      (index) => loadEpubSection(parsed, clampIndex(index, parsed.sections.length)),
      parsed.sections.length,
    )
  } finally {
    destroyEpub(parsed)
  }
}

function sectionFromText(index: number, title: string, text: string): ReaderSection {
  const trimmed = text.trim()
  if (!trimmed) return { index, title, html: '<p></p>', text: '' }
  return { index, title, html: plainTextToHtml(trimmed), text: trimmed }
}

function clampIndex(index: number, count: number): number {
  if (count <= 0) return 0
  return Math.min(Math.max(index, 0), count - 1)
}

function destroyEpub(parsed: ParsedEpub): void {
  parsed.book.destroy()
}
