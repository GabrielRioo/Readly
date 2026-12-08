import type { ReadingDayBook, ReadingDayRecord, ReadingProtectionRecord } from '../types/readingActivity.ts'
import { MONTHLY_READING_PROTECTIONS, dayKey, monthKey, parseDayKey } from '../types/readingActivity.ts'
import { db } from './db.ts'

export async function listReadingDays(): Promise<ReadingDayRecord[]> {
  return db.readingDays.toArray()
}

export async function listReadingProtections(month = monthKey(new Date())): Promise<string[]> {
  const record = await db.readingProtections.get(month)
  return record?.coveredDays ?? []
}

export async function coverReadingDay(day: string, at = new Date()): Promise<ReadingProtectionRecord | null> {
  const date = parseDayKey(day)
  if (date.getDay() === 0 || date.getDay() === 6) return null
  const id = monthKey(at)
  if (monthKey(date) !== id) return null
  const current = await db.readingProtections.get(id)
  const covered = current?.coveredDays ?? []
  if (covered.includes(day) || covered.length >= MONTHLY_READING_PROTECTIONS) return current ?? null
  const next: ReadingProtectionRecord = { id, coveredDays: [...covered, day] }
  await db.readingProtections.put(next)
  return next
}

export async function addReadingTime(bookId: string, title: string, ms: number, at = new Date()): Promise<void> {
  const amount = Math.round(ms)
  if (!bookId || amount < 250) return

  const id = dayKey(at)
  const current = await db.readingDays.get(id)
  const books = mergeBook(current?.books ?? [], { bookId, title: title.trim() || 'Livro', ms: amount })
  const totalMs = books.reduce((sum, book) => sum + book.ms, 0)
  await db.readingDays.put({ id, totalMs, books })
}

function mergeBook(books: ReadingDayBook[], next: ReadingDayBook): ReadingDayBook[] {
  const existing = books.find((book) => book.bookId === next.bookId)
  if (!existing) return [...books, next].sort((a, b) => b.ms - a.ms)
  return books
    .map((book) =>
      book.bookId === next.bookId ? { ...book, title: next.title || book.title, ms: book.ms + next.ms } : book,
    )
    .sort((a, b) => b.ms - a.ms)
}
