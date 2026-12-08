import type { ReadingDayBook, ReadingDayRecord } from '../types/readingActivity.ts'
import { dayKey } from '../types/readingActivity.ts'
import { db } from './db.ts'

export async function listReadingDays(): Promise<ReadingDayRecord[]> {
  return db.readingDays.toArray()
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
